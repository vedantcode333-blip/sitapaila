import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import Database from "better-sqlite3";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: "*" } });

const db = new Database("sitapaila.db");
db.exec(`CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  room TEXT NOT NULL DEFAULT 'world',
  x REAL NOT NULL DEFAULT 0,
  y REAL NOT NULL DEFAULT 0,
  z REAL NOT NULL DEFAULT 0,
  yaw REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)`);
db.exec(`CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Player',
  created_at INTEGER NOT NULL
)`);
db.exec(`CREATE TABLE IF NOT EXISTS leaderboard (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  created_at INTEGER NOT NULL
)`);
db.exec(`CREATE TABLE IF NOT EXISTS saves (
  client_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)`);

interface PlayerState { id: string; room: string; name: string; x: number; y: number; z: number; yaw: number; kind: "car" | "motorcycle"; lastT: number; }

function safeKind(v: any): "car" | "motorcycle" { return v === "motorcycle" ? "motorcycle" : "car"; }

const players = new Map<string, PlayerState>();
const rooms = new Map<string, Set<string>>();
function ensureRoom(r: string) { if (!rooms.has(r)) rooms.set(r, new Set()); return rooms.get(r)!; }
const saveStmt = db.prepare(`INSERT INTO players (id,room,x,y,z,yaw,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET room=excluded.room,x=excluded.x,y=excluded.y,z=excluded.z,yaw=excluded.yaw,updated_at=excluded.updated_at`);
const loadStmt = db.prepare(`SELECT room,x,y,z,yaw FROM players WHERE id=?`);
const upsertProfile = db.prepare(`INSERT INTO profiles (id,name,created_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name`);
const insertScore = db.prepare(`INSERT INTO leaderboard (name,score,created_at) VALUES (?,?,?)`);
const topScores = db.prepare(`SELECT name,score FROM leaderboard ORDER BY score DESC, created_at ASC LIMIT 10`);
const upsertSave = db.prepare(`INSERT INTO saves (client_id,data,updated_at) VALUES (?,?,?) ON CONFLICT(client_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at`);
const getSave = db.prepare(`SELECT data FROM saves WHERE client_id=?`);
const getProfile = db.prepare(`SELECT name FROM profiles WHERE id=?`);

function clamp(v: number, min: number, max: number) { return Math.max(min, Math.min(max, v)); }

io.on("connection", (socket) => {
  let room = "world";
  let state: PlayerState = { id: socket.id, room, name: "Player", x: 0, y: 0, z: 0, yaw: 0, kind: "car", lastT: Date.now() };

  socket.on("hello", (clientId: string, requestedRoom?: string, name?: string) => {
    if (requestedRoom && typeof requestedRoom === "string") room = requestedRoom.slice(0, 32);
    const safeName = (typeof name === "string" ? name : "Player").slice(0, 24);
    try { upsertProfile.run(clientId, safeName, Date.now()); } catch {}
    const row = loadStmt.get(clientId) as { room: string; x: number; y: number; z: number; yaw: number } | undefined;
    if (row) {
      state = { id: socket.id, room: row.room || room, name: safeName, x: row.x, y: row.y, z: row.z, yaw: row.yaw, kind: "car", lastT: Date.now() };
      room = state.room;
    } else {
      state = { id: socket.id, room, name: safeName, x: 0, y: 0, z: 0, yaw: 0, kind: "car", lastT: Date.now() };
    }
    players.set(socket.id, state);
    socket.join(room);
    ensureRoom(room).add(socket.id);
    socket.emit("init", { id: socket.id, room });
    socket.emit("spawn", { x: state.x, y: state.y, z: state.z, yaw: state.yaw });
    for (const p of players.values()) {
      if (p.id !== socket.id && p.room === room) socket.emit("player:join", { ...p });
    }
    socket.to(room).emit("player:join", { ...state });
  });

  socket.on("player:update", (data: any) => {
    const p = players.get(socket.id);
    if (!p) return;
    if (!data || typeof data.x !== "number") return;
    const now = Date.now();
    const dt = Math.max(0.001, (now - p.lastT) / 1000);
    const dist = Math.hypot(data.x - p.x, data.z - p.z);
    if (dist / dt > 130) return; // anti-cheat: reject too fast (top car speed is about 90 m/s)
    p.x = clamp(data.x, -10000, 10000);
    p.y = clamp(data.y, -100, 10000);
    p.z = clamp(data.z, -10000, 10000);
    p.yaw = typeof data.yaw === "number" ? data.yaw : p.yaw;
    p.kind = safeKind(data.kind);
    p.lastT = now;
    socket.to(p.room).emit("player:update", { ...p });
  });

  socket.on("rooms:list", () => {
    const list = Array.from(rooms.entries()).map(([r, s]) => ({ room: r, count: s.size }));
    socket.emit("rooms:data", list);
  });

  socket.on("room:join", (newRoom: string) => {
    const r = (newRoom || "world").slice(0, 32);
    const p = players.get(socket.id);
    if (!p) return;
    const old = p.room;
    rooms.get(old)?.delete(socket.id);
    socket.leave(old);
    p.room = r;
    ensureRoom(r).add(socket.id);
    socket.join(r);
    socket.emit("init", { id: socket.id, room: r });
    socket.emit("spawn", { x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  });

  let lastSubmit = 0;
  socket.on("leaderboard:submit", (name: string, score: number) => {
    const now = Date.now();
    if (now - lastSubmit < 5000) return;
    lastSubmit = now;
    const safeName = (typeof name === "string" ? name.trim() : "Player").slice(0, 24) || "Player";
    const safeScore = typeof score === "number" ? Math.max(0, Math.min(100000, Math.floor(score))) : 0;
    try { insertScore.run(safeName, safeScore, now); } catch (e) { console.error(e); }
  });

  socket.on("leaderboard:get", () => {
    try { socket.emit("leaderboard:data", topScores.all()); } catch (e) { console.error(e); }
  });

  socket.on("save:put", (clientId: string, data: any) => {
    try { upsertSave.run(String(clientId).slice(0, 64), JSON.stringify(data), Date.now()); } catch (e) { console.error(e); }
  });
  socket.on("save:get", (clientId: string) => {
    try {
      const row: any = getSave.get(String(clientId).slice(0, 64));
      if (row) socket.emit("save:data", JSON.parse(row.data));
      else socket.emit("save:data", null);
    } catch (e) { console.error(e); }
  });

  socket.on("disconnect", () => {
    const p = players.get(socket.id);
    if (p) {
      try { saveStmt.run(socket.id, p.room, p.x, p.y, p.z, p.yaw, Date.now()); } catch (e) { console.error(e); }
    }
    if (p) rooms.get(p.room)?.delete(socket.id);
    players.delete(socket.id);
    if (p) io.to(p.room).emit("player:leave", socket.id);
  });
});

const port = process.env.PORT || 3001;
httpServer.listen(port, () => console.log("server on", port));
