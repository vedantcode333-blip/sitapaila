import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

interface AICar { mesh: THREE.Mesh; path: [number, number][]; idx: number; t: number; speed: number; }

export class TrafficManager {
  cars: AICar[] = [];
  scene: THREE.Scene;
  terrain: Terrain;
  constructor(scene: THREE.Scene, terrain: Terrain, roads: { coords: [number, number][] }[]) {
    this.scene = scene;
    this.terrain = terrain;
    const geo = new THREE.BoxGeometry(4, 1.5, 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xcc3333 });
    for (let i = 0; i < 8; i++) {
      const road = roads[Math.floor(Math.random() * roads.length)];
      if (!road || road.coords.length < 2) continue;
      const mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh);
      this.cars.push({ mesh, path: road.coords, idx: 0, t: 0, speed: 8 + Math.random() * 6 });
    }
  }

  update(dt: number) {
    for (const c of this.cars) {
      const p0 = c.path[c.idx];
      const p1 = c.path[c.idx + 1];
      if (!p1) { c.idx = 0; c.t = 0; continue; }
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (segLen < 0.1) { c.idx++; c.t = 0; continue; }
      c.t += (c.speed * dt) / segLen;
      if (c.t >= 1) { c.t = 0; c.idx++; if (c.idx >= c.path.length - 1) c.idx = 0; continue; }
      const x = p0[0] + (p1[0] - p0[0]) * c.t;
      const z = p0[1] + (p1[1] - p0[1]) * c.t;
      const y = this.terrain.heightAt(x, z);
      c.mesh.position.set(x, y + 0.8, z);
      const ang = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
      c.mesh.rotation.y = ang;
    }
  }
}
