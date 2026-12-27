import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface RoadData { id: number; highway: string; name?: string; coords: [number, number][]; }

export function buildRoads(roads: RoadData[], terrain: Terrain): THREE.Mesh {
  const verts: number[] = [];
  const idxs: number[] = [];
  let v = 0;
  const widthFor = (h: string): number => {
    if (h === "motorway" || h === "trunk") return 12;
    if (h === "primary") return 9;
    if (h === "secondary") return 7;
    if (h === "tertiary") return 6;
    if (h === "residential" || h === "living_street") return 4.5;
    return 5;
  };
  for (const r of roads) {
    const pts = r.coords;
    if (pts.length < 2) continue;
    const hw = widthFor(r.highway) / 2;
    const left: number[][] = [];
    const right: number[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const y = terrain.heightAt(p[0], p[1]) + 0.08;
      left.push([p[0] + nx * hw, y, p[1] + nz * hw]);
      right.push([p[0] - nx * hw, y, p[1] - nz * hw]);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = v + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idxs.push(a, c, b, b, c, d);
    }
    for (let i = 0; i < pts.length; i++) {
      verts.push(...left[i], ...right[i]);
    }
    v += pts.length * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idxs);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.95, metalness: 0.0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
