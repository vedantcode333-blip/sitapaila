import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface BuildingData { id: number; type: string; height: number; coords: [number, number][]; }

const CHUNK = 200;

export function buildBuildings(buildings: BuildingData[], terrain: Terrain): THREE.Group {
  const chunks = new Map<string, { positions: number[]; normals: number[]; colors: number[]; indices: number[]; vi: number }>();
  const getChunk = (cx: number, cz: number) => {
    const key = `${cx},${cz}`;
    if (!chunks.has(key)) chunks.set(key, { positions: [], normals: [], colors: [], indices: [], vi: 0 });
    return chunks.get(key)!;
  };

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
    const ck = getChunk(Math.floor(cx / CHUNK), Math.floor(cz / CHUNK));
    for (const f of faces) {
      const i0 = ck.vi;
      for (const ci of f) {
        ck.positions.push(...corners[ci]);
        ck.normals.push(0, 1, 0);
        ck.colors.push(...col);
      }
      ck.indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      ck.vi += 4;
    }
  }

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
  for (const [key, c] of chunks) {
    const [cx, cz] = key.split(",").map(Number);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(c.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(c.normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(c.colors, 3));
    geo.setIndex(c.indices);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.center = new THREE.Vector3(cx * CHUNK + CHUNK / 2, 0, cz * CHUNK + CHUNK / 2);
    mesh.userData.chunkKey = key;
    group.add(mesh);
  }
  return group;
}
