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

interface PlayerState { id: string; room: string; x: number; y: number; z: number; yaw: number; }

const players = new Map<string, PlayerState>();
const saveStmt = db.prepare(`INSERT INTO players (id,room,x,y,z,yaw,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET room=excluded.room,x=excluded.x,y=excluded.y,z=excluded.z,yaw=excluded.yaw,updated_at=excluded.updated_at`);
const loadStmt = db.prepare(`SELECT room,x,y,z,yaw FROM players WHERE id=?`);

function clamp(v: number, min: number, max: number) { return Math.max(min, Math.min(max, v)); }

io.on("connection", (socket) => {
  let room = "world";
  let state: PlayerState = { id: socket.id, room, x: 0, y: 0, z: 0, yaw: 0 };

  socket.on("hello", (clientId: string, requestedRoom?: string) => {
    if (requestedRoom && typeof requestedRoom === "string") room = requestedRoom.slice(0, 32);
    const row = loadStmt.get(clientId) as { room: string; x: number; y: number; z: number; yaw: number } | undefined;
    if (row) {
      state = { id: socket.id, room: row.room || room, x: row.x, y: row.y, z: row.z, yaw: row.yaw };
      room = state.room;
    } else {
      state = { id: socket.id, room, x: 0, y: 0, z: 0, yaw: 0 };
    }
    players.set(socket.id, state);
    socket.join(room);
    socket.emit("init", { id: socket.id, room });
    socket.emit("spawn", { x: state.x, y: state.y, z: state.z, yaw: state.yaw });
    // send existing players in room
    for (const p of players.values()) {
      if (p.id !== socket.id && p.room === room) socket.emit("player:join", p);
    }
    socket.to(room).emit("player:join", state);
  });

  const lastUpdate = { t: 0 };
  socket.on("player:update", (data: any) => {
    const now = Date.now();
    if (now - lastUpdate.t < 50) return;
    lastUpdate.t = now;
    const p = players.get(socket.id);
    if (!p) return;
    if (!data || typeof data.x !== "number") return;
    p.x = clamp(data.x, -10000, 10000);
    p.y = clamp(data.y, -100, 10000);
    p.z = clamp(data.z, -10000, 10000);
    p.yaw = typeof data.yaw === "number" ? data.yaw : p.yaw;
    socket.to(p.room).emit("player:update", p);
  });

  socket.on("disconnect", () => {
    const p = players.get(socket.id);
    if (p) {
      try { saveStmt.run(socket.id, p.room, p.x, p.y, p.z, p.yaw, Date.now()); } catch (e) { console.error(e); }
    }
    players.delete(socket.id);
    if (p) io.to(p.room).emit("player:leave", socket.id);
  });
});

const port = process.env.PORT || 3001;
httpServer.listen(port, () => console.log("server on", port));
