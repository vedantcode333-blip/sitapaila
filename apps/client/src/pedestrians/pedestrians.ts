import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export class PedestrianManager {
  people: { mesh: THREE.Mesh; path: [number, number][]; idx: number; t: number; speed: number }[] = [];
  scene: THREE.Scene;
  terrain: Terrain;
  constructor(scene: THREE.Scene, terrain: Terrain, roads: { coords: [number, number][] }[]) {
    this.scene = scene;
    this.terrain = terrain;
    const geo = new THREE.CapsuleGeometry(0.3, 1.0, 6, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffcc99 });
    for (let i = 0; i < 20; i++) {
      const road = roads[Math.floor(Math.random() * roads.length)];
      if (!road || road.coords.length < 2) continue;
      const mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh);
      this.people.push({ mesh, path: road.coords, idx: 0, t: 0, speed: 1.2 + Math.random() * 0.8 });
    }
  }
  update(dt: number) {
    for (const p of this.people) {
      const p0 = p.path[p.idx];
      const p1 = p.path[p.idx + 1];
      if (!p1) { p.idx = 0; p.t = 0; continue; }
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (segLen < 0.1) { p.idx++; p.t = 0; continue; }
      p.t += (p.speed * dt) / segLen;
      if (p.t >= 1) { p.t = 0; p.idx++; if (p.idx >= p.path.length - 1) p.idx = 0; continue; }
      const x = p0[0] + (p1[0] - p0[0]) * p.t;
      const z = p0[1] + (p1[1] - p0[1]) * p.t;
      const y = this.terrain.heightAt(x, z);
      p.mesh.position.set(x, y + 0.8, z);
      p.mesh.rotation.y = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
    }
  }
}
