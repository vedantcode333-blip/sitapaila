import { io, Socket } from "socket.io-client";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { prepareVehicle } from "../vehicles/vehicleUtils";

export type VehicleKind = "car" | "motorcycle";

export interface RemotePlayer {
  id: string;
  mesh: THREE.Group;
  target: THREE.Vector3;
  yaw: number;
  kind: VehicleKind;
}

const remoteCache = new Map<VehicleKind, THREE.Object3D>();
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

/** Load one vehicle model, centred, facing the same way as the local model. */
async function loadVehicleModel(kind: VehicleKind): Promise<THREE.Object3D | null> {
  const cached = remoteCache.get(kind);
  if (cached) return cached.clone(true);
  const url = kind === "motorcycle" ? "/assets/vehicles/bike.glb" : "/assets/vehicles/car.glb";
  try {
    const gltf: any = await new Promise((res, rej) => loader.load(url, res, undefined, rej));
    const model = gltf.scene;
    model.scale.setScalar(kind === "motorcycle" ? 1 : 2.35);
    // the local models use the same half turn, so a remote player never faces backwards
    model.rotation.y = Math.PI;
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    prepareVehicle(model, kind === "motorcycle" ? "bike" : "car");
    remoteCache.set(kind, model);
    return model.clone(true);
  } catch (e) {
    console.error("remote " + kind + " model load failed", e);
    return null;
  }
}

export class MultiplayerClient {
  socket: Socket;
  remotes = new Map<string, RemotePlayer>();
  scene: THREE.Scene;
  sendTimer = 0;
  clientId: string;
  onSpawn?: (p: { x: number; y: number; z: number; yaw: number; kind?: VehicleKind }) => void;
  rooms: { room: string; count: number }[] = [];
  leaderboard: { name: string; score: number }[] = [];

  constructor(scene: THREE.Scene, onSpawn?: (p: { x: number; y: number; z: number; yaw: number; kind?: VehicleKind }) => void) {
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
    this.socket.on("spawn", (p: { x: number; y: number; z: number; yaw: number; kind?: VehicleKind }) => {
      if (this.onSpawn) this.onSpawn(p);
    });
    this.socket.on("rooms:data", (list: { room: string; count: number }[]) => {
      this.rooms = list;
    });
    this.socket.on("leaderboard:data", (list: { name: string; score: number }[]) => {
      this.leaderboard = list;
    });
    this.socket.on("player:join", (p: { id: string; x: number; y: number; z: number; yaw: number; kind?: VehicleKind }) => {
      if (this.remotes.has(p.id)) return;
      const kind: VehicleKind = p.kind === "motorcycle" ? "motorcycle" : "car";
      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);
      group.rotation.y = p.yaw;
      this.scene.add(group);
      this.remotes.set(p.id, { id: p.id, mesh: group, target: new THREE.Vector3(p.x, p.y, p.z), yaw: p.yaw, kind });
      loadVehicleModel(kind).then((model) => { if (model) group.add(model); });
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

  update(dt: number, selfPos: THREE.Vector3, selfYaw: number, kind: VehicleKind = "car") {
    this.sendTimer += dt;
    if (this.sendTimer > 0.1) {
      this.sendTimer = 0;
      this.socket.emit("player:update", { x: selfPos.x, y: selfPos.y, z: selfPos.z, yaw: selfYaw, kind });
    }
    for (const r of this.remotes.values()) {
      r.mesh.position.lerp(r.target, 0.2);
      r.mesh.rotation.y = r.yaw;
    }
  }
}
