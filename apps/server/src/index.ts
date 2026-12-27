import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: "*" } });

interface PlayerState { id: string; x: number; y: number; z: number; yaw: number; }

const players = new Map<string, PlayerState>();

io.on("connection", (socket) => {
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
    players.delete(socket.id);
    io.emit("player:leave", socket.id);
  });
});

// send existing players to new client
io.on("connection", (socket) => {
  for (const p of players.values()) {
    if (p.id !== socket.id) socket.emit("player:join", p);
  }
});

const port = process.env.PORT || 3001;
httpServer.listen(port, () => console.log("server on", port));
