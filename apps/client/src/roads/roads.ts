import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface RoadData { id: number; highway: string; name?: string; coords: [number, number][]; }

const CHUNK = 200;

export function buildRoads(roads: RoadData[], terrain: Terrain): THREE.Group {
  const chunks = new Map<string, { verts: number[]; idxs: number[]; v: number }>();
  const getChunk = (cx: number, cz: number) => {
    const key = `${Math.floor(cx / CHUNK)},${Math.floor(cz / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, { verts: [], idxs: [], v: 0 });
    return { key, c: chunks.get(key)! };
  };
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
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const { key, c } = getChunk(cx, cz);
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
    const v0 = c.v;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = v0 + i * 2;
      const b = a + 1;
      const c2 = a + 2;
      const d = a + 3;
      c.idxs.push(a, c2, b, b, c2, d);
    }
    for (let i = 0; i < pts.length; i++) {
      c.verts.push(...left[i], ...right[i]);
    }
    c.v += pts.length * 2;
    // store center on chunk mesh later
  }

  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1f1f1f";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 20 + Math.random() * 40;
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(x, y, 1, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1f1f1f, roughness: 0.85, metalness: 0.05, map: tex });
  const group = new THREE.Group();
  for (const [key, c] of chunks) {
    const [cx, cz] = key.split(",").map(Number);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(c.verts, 3));
    geo.setIndex(c.idxs);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.userData.center = new THREE.Vector3(cx * CHUNK + CHUNK / 2, 0, cz * CHUNK + CHUNK / 2);
    group.add(mesh);
  }
  return group;
}
