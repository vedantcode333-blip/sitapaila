import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface RoadData { id: number; highway: string; name?: string; coords: [number, number][]; }

const CHUNK = 200;

function createAsphaltTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#2a2a2c";
  ctx.fillRect(0, 0, size, size);
  // coarse aggregate
  for (let i = 0; i < 26000; i++) {
    const g = 28 + Math.random() * 46;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const s = 1 + Math.random() * 2.2;
    ctx.fillStyle = `rgba(${g},${g},${g + 2},0.7)`;
    ctx.fillRect(x, y, s, s);
  }
  // patched repairs
  for (let i = 0; i < 7; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    ctx.fillStyle = `rgba(${18 + Math.random() * 20},${18 + Math.random() * 20},${20 + Math.random() * 20},0.35)`;
    ctx.fillRect(x, y, 30 + Math.random() * 90, 18 + Math.random() * 60);
  }
  // fine cracks
  ctx.strokeStyle = "rgba(12,12,14,0.55)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 22; i++) {
    let x = Math.random() * size, y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (Math.random() - 0.5) * 36;
      y += (Math.random() - 0.5) * 36;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // lighter worn wheel bands along the road (u across width)
  const band = ctx.createLinearGradient(0, 0, size, 0);
  band.addColorStop(0.0, "rgba(70,70,72,0.25)");
  band.addColorStop(0.2, "rgba(60,60,62,0.18)");
  band.addColorStop(0.5, "rgba(20,20,22,0.20)");
  band.addColorStop(0.8, "rgba(60,60,62,0.18)");
  band.addColorStop(1.0, "rgba(70,70,72,0.25)");
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 30000; i++) {
    const g = 90 + Math.random() * 90;
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

export function buildRoads(roads: RoadData[], terrain: Terrain): THREE.Group {
  const chunks = new Map<string, { verts: number[]; uvs: number[]; idxs: number[]; v: number }>();
  const getChunk = (cx: number, cz: number) => {
    const key = `${Math.floor(cx / CHUNK)},${Math.floor(cz / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, { verts: [], uvs: [], idxs: [], v: 0 });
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
    const { c } = getChunk(cx, cz);
    const hw = widthFor(r.highway) / 2;
    const left: number[][] = [];
    const right: number[][] = [];
    const vCoords: number[] = [];
    let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      // sample a few points across the width so the road follows the terrain
      const yC = terrain.heightAt(p[0], p[1]);
      const yL = terrain.heightAt(p[0] + nx * hw, p[1] + nz * hw);
      const yR = terrain.heightAt(p[0] - nx * hw, p[1] - nz * hw);
      const yLift = 0.12;
      left.push([p[0] + nx * hw, Math.max(yC, yL) + yLift, p[1] + nz * hw]);
      right.push([p[0] - nx * hw, Math.max(yC, yR) + yLift, p[1] - nz * hw]);
      vCoords.push(dist / 14);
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
      c.uvs.push(0, vCoords[i], 1, vCoords[i]);
    }
    c.v += pts.length * 2;
  }

  const { map, bump } = createAsphaltTextures();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.92, metalness: 0.02,
    map, bumpMap: bump, bumpScale: 0.04,
  });
  const group = new THREE.Group();
  for (const [key, c] of chunks) {
    const [cx, cz] = key.split(",").map(Number);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(c.verts, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(c.uvs, 2));
    geo.setIndex(c.idxs);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.userData.center = new THREE.Vector3(cx * CHUNK + CHUNK / 2, 0, cz * CHUNK + CHUNK / 2);
    group.add(mesh);
  }
  return group;
}
