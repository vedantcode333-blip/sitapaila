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
  x REAL NOT NULL DEFAULT 0,
  y REAL NOT NULL DEFAULT 0,
  z REAL NOT NULL DEFAULT 0,
  yaw REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)`);

interface PlayerState { id: string; x: number; y: number; z: number; yaw: number; }

const players = new Map<string, PlayerState>();
const saveStmt = db.prepare(`INSERT INTO players (id,x,y,z,yaw,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,yaw=excluded.yaw,updated_at=excluded.updated_at`);
const loadStmt = db.prepare(`SELECT x,y,z,yaw FROM players WHERE id=?`);

io.on("connection", (socket) => {
  socket.on("hello", (clientId: string) => {
    const row = loadStmt.get(clientId) as { x: number; y: number; z: number; yaw: number } | undefined;
    if (row) socket.emit("spawn", row);
  });

  const state: PlayerState = { id: socket.id, x: 0, y: 0, z: 0, yaw: 0 };
  players.set(socket.id, state);
  socket.emit("init", { id: socket.id });
  socket.broadcast.emit("player:join", state);

  socket.on("player:update", (data: { x: number; y: number; z: number; yaw: number }) => {
    const p = players.get(socket.id);
    if (!p) return;
    p.x = data.x; p.y = data.y; p.z = data.z; p.yaw = data.yaw;
    socket.broadcast.emit("player:update", p);
  });

  socket.on("disconnect", () => {
    const p = players.get(socket.id);
    if (p) {
      try { saveStmt.run(socket.id, p.x, p.y, p.z, p.yaw, Date.now()); } catch (e) { console.error(e); }
    }
    players.delete(socket.id);
    io.emit("player:leave", socket.id);
  });
});

io.on("connection", (socket) => {
  for (const p of players.values()) {
    if (p.id !== socket.id) socket.emit("player:join", p);
  }
});

const port = process.env.PORT || 3001;
httpServer.listen(port, () => console.log("server on", port));
