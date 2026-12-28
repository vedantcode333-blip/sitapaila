import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface WaterData { type: string; coords: [number, number][]; }

/**
 * Water surfaces. Only closed water areas (ponds, lakes) are drawn: rivers,
 * streams and canals are OSM lines, and turning a line into a fan creates huge
 * floating triangles.
 */
export function buildWater(water: WaterData[], terrain: Terrain, scene: THREE.Scene): void {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x2a7fa8, transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.15,
    side: THREE.DoubleSide,
  });
  for (const w of water) {
    if (w.type !== "water") continue;
    const pts = w.coords;
    if (pts.length < 3) continue;
    let cx = 0, cz = 0;
    for (const p of pts) { cx += p[0]; cz += p[1]; }
    cx /= pts.length; cz /= pts.length;
    const positions: number[] = [];
    const indices: number[] = [];
    const yAt = (x: number, z: number) => terrain.heightAt(x, z) - 0.25;
    // centre vertex, then the rim
    positions.push(cx, yAt(cx, cz), cz);
    for (const p of pts) positions.push(p[0], yAt(p[0], p[1]), p[1]);
    for (let i = 0; i < pts.length; i++) {
      const a = 1 + i, b = 1 + ((i + 1) % pts.length);
      indices.push(0, a, b);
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
