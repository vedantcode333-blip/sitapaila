import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface BuildingData { id: number; type: string; height: number; coords: [number, number][]; }

const CHUNK = 200;

function createFacadeTexture(kind: "residential" | "other"): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  // wall base
  ctx.fillStyle = kind === "residential" ? "#c9b79c" : "#b9bdc2";
  ctx.fillRect(0, 0, size, size);
  // subtle plaster mottling
  for (let i = 0; i < 1400; i++) {
    const g = 150 + Math.random() * 70;
    ctx.fillStyle = `rgba(${g},${g - 8},${g - 18},0.12)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 6, 2 + Math.random() * 6);
  }
  // one texture tile = 2 windows x 2 floors
  const cols = 2, rows = 2;
  const cw = size / cols, ch = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + cw * 0.22;
      const wy = r * ch + ch * 0.2;
      const ww = cw * 0.56, wh = ch * 0.48;
      // frame
      ctx.fillStyle = kind === "residential" ? "#6b5742" : "#4c5157";
      ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      // glass with sky reflection
      const grad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grad.addColorStop(0, "#9fc3dd");
      grad.addColorStop(0.45, "#3d5a70");
      grad.addColorStop(1, "#1e2c38");
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);
      // mullions
      ctx.fillStyle = kind === "residential" ? "#6b5742" : "#4c5157";
      ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      ctx.fillRect(wx, wy + wh / 2 - 2, ww, 4);
      // sill
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(wx - 8, wy + wh + 6, ww + 16, 5);
    }
    // floor band
    ctx.fillStyle = "rgba(0,0,0,0.1)";
    ctx.fillRect(0, (r + 1) * ch - 4, size, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildBuildings(buildings: BuildingData[], terrain: Terrain): THREE.Group {
  const chunks = new Map<string, { positions: number[]; normals: number[]; colors: number[]; uvs: number[]; indices: number[]; vi: number; roofIndices: number[]; roofVi: number }>();
  const getChunk = (cx: number, cz: number) => {
    const key = `${cx},${cz}`;
    if (!chunks.has(key)) chunks.set(key, { positions: [], normals: [], colors: [], uvs: [], indices: [], vi: 0, roofIndices: [], roofVi: 0 });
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
    // walls: each face is ordered as bottom-left, top-left, top-right, bottom-right
    // so the triangle winding matches the outward normal.
    const walls: { idx: number[]; normal: [number, number, number]; uw: number; uh: number }[] = [
      { idx: [0, 4, 5, 1], normal: [0, 0, -1], uw: w, uh: h }, // front (-z)
      { idx: [3, 2, 6, 7], normal: [0, 0, 1], uw: w, uh: h },  // back (+z)
      { idx: [0, 3, 7, 4], normal: [-1, 0, 0], uw: d, uh: h }, // left
      { idx: [1, 5, 6, 2], normal: [1, 0, 0], uw: d, uh: h },  // right
    ];
    const col = b.type === "residential" ? [1.0, 0.99, 0.96] : [0.86, 0.9, 0.98];
    const ck = getChunk(Math.floor(cx / CHUNK), Math.floor(cz / CHUNK));
    const tileW = 4.2; // metres per facade tile (2 windows)
    const tileH = 6.0; // metres per facade tile (2 floors)
    for (const face of walls) {
      const i0 = ck.vi;
      const n = face.normal;
      for (let k = 0; k < 4; k++) {
        const p = corners[face.idx[k]];
        ck.positions.push(p[0], p[1], p[2]);
        ck.normals.push(n[0], n[1], n[2]);
        ck.colors.push(col[0], col[1], col[2]);
      }
      // uv: k 0 = bottom-left, 1 = top-left, 2 = top-right, 3 = bottom-right
      const ru = face.uw / tileW, rv = face.uh / tileH;
      ck.uvs.push(0, 0, 0, rv, ru, rv, ru, 0);
      ck.indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      ck.vi += 4;
    }
    // roof
    {
      const i0 = ck.roofVi;
      const roof = [4, 7, 6, 5];
      for (const ci of roof) {
        const p = corners[ci];
        ck.positions.push(p[0], p[1], p[2]);
        ck.normals.push(0, 1, 0);
        ck.colors.push(0.55, 0.52, 0.48);
        ck.uvs.push(0, 0);
      }
      ck.roofIndices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      ck.roofVi += 4;
    }
  }

  const group = new THREE.Group();
  const facadeMat = createFacadeTexture("residential");
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 });
  const wallMat = new THREE.MeshStandardMaterial({ map: facadeMat, vertexColors: true, roughness: 0.82, metalness: 0.03 });
  for (const [key, c] of chunks) {
    const [cx, cz] = key.split(",").map(Number);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(c.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(c.normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(c.colors, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(c.uvs, 2));
    geo.setIndex(c.indices);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.center = new THREE.Vector3(cx * CHUNK + CHUNK / 2, 0, cz * CHUNK + CHUNK / 2);
    mesh.userData.chunkKey = key;
    group.add(mesh);
    // roof geometry appended as a second mesh sharing the same chunk center
    if (c.roofIndices.length) {
      const rgeo = new THREE.BufferGeometry();
      rgeo.setAttribute("position", new THREE.Float32BufferAttribute(c.positions, 3));
      rgeo.setAttribute("normal", new THREE.Float32BufferAttribute(c.normals, 3));
      rgeo.setAttribute("color", new THREE.Float32BufferAttribute(c.colors, 3));
      rgeo.setIndex(c.roofIndices);
      const rmesh = new THREE.Mesh(rgeo, roofMat);
      rmesh.castShadow = true;
      rmesh.receiveShadow = true;
      rmesh.userData.center = mesh.userData.center;
      rmesh.userData.chunkKey = key + ":roof";
      group.add(rmesh);
    }
  }
  return group;
}
