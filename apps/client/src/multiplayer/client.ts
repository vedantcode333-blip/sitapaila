import { io, Socket } from "socket.io-client";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export interface RemotePlayer { id: string; mesh: THREE.Group; target: THREE.Vector3; yaw: number; }

async function loadBikeWithRider(group: THREE.Group) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  try {
    const bikeGltf: any = await new Promise((res, rej) => loader.load("/assets/vehicles/bike.glb", res, undefined, rej));
    const bikeModel = bikeGltf.scene;
    bikeModel.scale.setScalar(1);
    const bbox = new THREE.Box3().setFromObject(bikeModel);
    const bcenter = bbox.getCenter(new THREE.Vector3());
    bikeModel.position.sub(bcenter);
    group.add(bikeModel);
  } catch (e) {
    console.error("remote bike model load failed", e);
  }
  try {
    const humanGltf: any = await new Promise((res, rej) => loader.load("/assets/vehicles/human.glb", res, undefined, rej));
    const humanModel = humanGltf.scene;
    humanModel.scale.setScalar(0.9);
    const hbox = new THREE.Box3().setFromObject(humanModel);
    const hcenter = hbox.getCenter(new THREE.Vector3());
    humanModel.position.sub(hcenter);
    humanModel.position.y += 0.6;
    humanModel.position.z -= 0.1;
    group.add(humanModel);
  } catch (e) {
    console.error("remote human model load failed", e);
  }
}

export class MultiplayerClient {
  socket: Socket;
  remotes = new Map<string, RemotePlayer>();
  scene: THREE.Scene;
  sendTimer = 0;
  clientId: string;
  onSpawn?: (p: { x: number; y: number; z: number; yaw: number }) => void;
  rooms: { room: string; count: number }[] = [];
  leaderboard: { name: string; score: number }[] = [];

  constructor(scene: THREE.Scene, onSpawn?: (p: { x: number; y: number; z: number; yaw: number }) => void) {
    this.scene = scene;
    this.onSpawn = onSpawn;
    this.clientId = localStorage.getItem("sitapaila_client_id") || ("c_" + Math.random().toString(36).slice(2));
    localStorage.setItem("sitapaila_client_id", this.clientId);
    const url = window.location.port === "3000" ? window.location.origin : `${window.location.protocol}//${window.location.hostname}:3001`;
    this.socket = io(url, { reconnection: true, timeout: 5000 });
    const name = localStorage.getItem("sitapaila_name") || "Player";
    this.socket.on("connect", () => {
      this.socket.emit("hello", this.clientId, "world", name);
    });
    this.socket.on("spawn", (p: { x: number; y: number; z: number; yaw: number }) => {
      if (this.onSpawn) this.onSpawn(p);
    });
    this.socket.on("rooms:data", (list: { room: string; count: number }[]) => {
      this.rooms = list;
    });
    this.socket.on("leaderboard:data", (list: { name: string; score: number }[]) => {
      this.leaderboard = list;
    });
    this.socket.on("player:join", (p: { id: string; x: number; y: number; z: number; yaw: number }) => {
      if (this.remotes.has(p.id)) return;
      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);
      this.scene.add(group);
      this.remotes.set(p.id, { id: p.id, mesh: group, target: new THREE.Vector3(p.x, p.y, p.z), yaw: p.yaw });
      loadBikeWithRider(group);
    });
    this.socket.on("player:update", (p: { id: string; x: number; y: number; z: number; yaw: number }) => {
      const r = this.remotes.get(p.id);
      if (!r) return;
      r.target.set(p.x, p.y, p.z);
      r.yaw = p.yaw;
    });
    this.socket.on("player:leave", (id: string) => {
      const r = this.remotes.get(id);
      if (r) { this.scene.remove(r.mesh); this.remotes.delete(id); }
    });
  }

  requestRooms() { this.socket.emit("rooms:list"); }
  joinRoom(name: string) { this.socket.emit("room:join", name); }
  submitScore(name: string, score: number) { this.socket.emit("leaderboard:submit", name, score); }
  requestLeaderboard() { this.socket.emit("leaderboard:get"); }
  saveState(data: any) { this.socket.emit("save:put", this.clientId, data); }
  loadState(cb: (d: any) => void) {
    this.socket.emit("save:get", this.clientId);
    this.socket.once("save:data", (d: any) => cb(d));
  }

  update(dt: number, selfPos: THREE.Vector3, selfYaw: number) {
    this.sendTimer += dt;
    if (this.sendTimer > 0.1) {
      this.sendTimer = 0;
      this.socket.emit("player:update", { x: selfPos.x, y: selfPos.y, z: selfPos.z, yaw: selfYaw });
    }
    for (const r of this.remotes.values()) {
      r.mesh.position.lerp(r.target, 0.2);
      r.mesh.rotation.y = r.yaw;
    }
  }
}
