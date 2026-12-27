import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface BuildingData { id: number; type: string; height: number; coords: [number, number][]; }

export function buildBuildings(buildings: BuildingData[], terrain: Terrain): THREE.Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vi = 0;
  for (const b of buildings) {
    const xs = b.coords.map((c) => c[0]);
    const zs = b.coords.map((c) => c[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs);
    const minz = Math.min(...zs), maxz = Math.max(...zs);
    const cx = (minx + maxx) / 2;
    const cz = (minz + maxz) / 2;
    const w = Math.max(2, maxx - minx);
    const d = Math.max(2, maxz - minz);
    const h = b.height;
    const baseY = terrain.heightAt(cx, cz);
    // box: 8 corners
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const z0 = cz - d / 2, z1 = cz + d / 2;
    const y0 = baseY, y1 = baseY + h;
    const corners = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
    ];
    const faces = [
      [0,1,2,3], [4,7,6,5], [0,4,5,1], [3,2,6,7], [0,3,7,4], [1,5,6,2],
    ];
    const col = b.type === "residential" ? [0.75, 0.7, 0.62] : [0.6, 0.6, 0.65];
    for (const f of faces) {
      const i0 = vi; 
      for (const ci of f) {
        positions.push(...corners[ci]);
        normals.push(0, 1, 0);
        colors.push(...col);
      }
      indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      vi += 4;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
