import { io, Socket } from "socket.io-client";
import * as THREE from "three";

export interface RemotePlayer { id: string; mesh: THREE.Mesh; target: THREE.Vector3; yaw: number; }

export class MultiplayerClient {
  socket: Socket;
  remotes = new Map<string, RemotePlayer>();
  scene: THREE.Scene;
  sendTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const url = `${window.location.protocol}//${window.location.hostname}:3001`;
    this.socket = io(url, { reconnection: true, timeout: 5000 });
    this.socket.on("player:join", (p: { id: string; x: number; y: number; z: number; yaw: number }) => {
      if (this.remotes.has(p.id)) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 1.5, 2), new THREE.MeshStandardMaterial({ color: 0x3366cc }));
      mesh.position.set(p.x, p.y, p.z);
      this.scene.add(mesh);
      this.remotes.set(p.id, { id: p.id, mesh, target: new THREE.Vector3(p.x, p.y, p.z), yaw: p.yaw });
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

  update(dt: number, selfPos: THREE.Vector3, selfYaw: number) {
    // send
    this.sendTimer += dt;
    if (this.sendTimer > 0.1) {
      this.sendTimer = 0;
      this.socket.emit("player:update", { x: selfPos.x, y: selfPos.y, z: selfPos.z, yaw: selfYaw });
    }
    // interpolate remotes
    for (const r of this.remotes.values()) {
      r.mesh.position.lerp(r.target, 0.2);
      r.mesh.rotation.y = r.yaw;
    }
  }
}
