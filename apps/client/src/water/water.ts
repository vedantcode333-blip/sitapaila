import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface WaterData { type: string; coords: [number, number][]; }

export function buildWater(water: WaterData[], terrain: Terrain, scene: THREE.Scene): void {
  const mat = new THREE.MeshStandardMaterial({ color: 0x1e6fa8, transparent: true, opacity: 0.7, roughness: 0.2, metalness: 0.1 });
  for (const w of water) {
    const pts = w.coords;
    if (pts.length < 3) continue;
    const positions: number[] = [];
    const indices: number[] = [];
    // fan triangulation
    const base = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      indices.push(base, i, i + 1);
    }
    for (const p of pts) {
      const y = terrain.heightAt(p[0], p[1]) - 0.3;
      positions.push(p[0], y, p[1]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
