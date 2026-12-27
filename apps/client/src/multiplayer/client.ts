import { io, Socket } from "socket.io-client";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export interface RemotePlayer { id: string; mesh: THREE.Group; target: THREE.Vector3; yaw: number; }

function addRider(group: THREE.Group) {
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcc99 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x2244aa });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), skinMat);
  head.position.set(0, 0.95, -0.15);
  group.add(head);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, 0.2), clothMat);
  torso.position.set(0, 0.55, -0.15);
  group.add(torso);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), clothMat);
  armL.position.set(-0.25, 0.55, 0.0);
  group.add(armL);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), clothMat);
  armR.position.set(0.25, 0.55, 0.0);
  group.add(armR);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.12), clothMat);
  legL.position.set(-0.12, 0.2, 0.1);
  group.add(legL);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.12), clothMat);
  legR.position.set(0.12, 0.2, 0.1);
  group.add(legR);
}

async function loadBikeModel(group: THREE.Group) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  try {
    const gltf: any = await new Promise((res, rej) => loader.load("/assets/vehicles/bike.glb", res, undefined, rej));
    const model = gltf.scene;
    model.scale.setScalar(1);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    group.add(model);
  } catch (e) {
    console.error("remote bike model load failed", e);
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
      addRider(group);
      this.scene.add(group);
      this.remotes.set(p.id, { id: p.id, mesh: group, target: new THREE.Vector3(p.x, p.y, p.z), yaw: p.yaw });
      loadBikeModel(group);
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
