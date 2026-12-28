import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface BuildingData { id: number; type: string; height: number; coords: [number, number][]; }

const CHUNK = 200;

type FacadeStyle = "plaster" | "brick";

/** Deterministic pseudo random number in [0, 1) from a number. */
function rand(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Wall colours (multiplied with the plaster texture, which is near-white).
const RESIDENTIAL_COLORS: [number, number, number][] = [
  [0.98, 0.94, 0.84], // cream
  [0.95, 0.95, 0.94], // white
  [0.96, 0.88, 0.68], // pale yellow
  [0.89, 0.73, 0.60], // peach
  [0.84, 0.63, 0.52], // terracotta
  [0.80, 0.85, 0.89], // pale blue
  [0.62, 0.72, 0.78], // blue-grey
  [0.91, 0.79, 0.81], // pink
  [0.82, 0.82, 0.78], // grey
  [0.96, 0.90, 0.79], // sand
];
const OTHER_COLORS: [number, number, number][] = [
  [0.95, 0.95, 0.94],
  [0.88, 0.89, 0.88],
  [0.82, 0.86, 0.90],
  [0.93, 0.89, 0.80],
  [0.80, 0.88, 0.85],
  [0.90, 0.84, 0.86],
];
const ROOF_COLORS: [number, number, number][] = [
  [0.62, 0.61, 0.58], // concrete
  [0.52, 0.52, 0.50], // dark concrete
  [0.70, 0.69, 0.66], // light concrete
  [0.58, 0.24, 0.18], // red metal sheet
  [0.32, 0.44, 0.56], // blue metal sheet
  [0.30, 0.44, 0.34], // green metal sheet
  [0.72, 0.75, 0.77], // galvanised sheet
];
const RESIDENTIAL_TYPES = new Set(["yes", "residential", "house", "apartments", "terrace", "detached", "bungalow", "hut", "barn", "shed"]);

function createFacadeTexture(kind: FacadeStyle): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  if (kind === "brick") {
    ctx.fillStyle = "#c9a28c";
    ctx.fillRect(0, 0, size, size);
    // brick courses
    const bh = 14, bw = 42;
    for (let row = 0; row * bh < size; row++) {
      const offset = (row % 2) * (bw / 2);
      for (let x = -bw; x < size + bw; x += bw) {
        const g = 170 + Math.random() * 45;
        ctx.fillStyle = `rgba(${g},${g - 58},${g - 76},0.35)`;
        ctx.fillRect(x + offset + 1, row * bh + 1, bw - 2, bh - 2);
      }
      ctx.fillStyle = "rgba(235,222,210,0.28)";
      ctx.fillRect(0, row * bh, size, 1.4);
    }
  } else {
    // plaster: light neutral base so the per-building tint shows
    ctx.fillStyle = "#e6e1d5";
    ctx.fillRect(0, 0, size, size);
    // subtle plaster mottling
    for (let i = 0; i < 2200; i++) {
      const g = 190 + Math.random() * 50;
      ctx.fillStyle = `rgba(${g},${g - 6},${g - 16},0.10)`;
      const w = 2 + Math.random() * 8;
      ctx.fillRect(Math.random() * size, Math.random() * size, w, w);
    }
    // rain streaks below the floor bands
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * size;
      const y = Math.floor(Math.random() * 2) * (size / 2) + 6;
      const h = 20 + Math.random() * 60;
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, "rgba(60,55,45,0.16)");
      grad.addColorStop(1, "rgba(60,55,45,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, 2 + Math.random() * 4, h);
    }
  }

  // one texture tile = 2 windows x 2 floors
  const cols = 2, rows = 2;
  const cw = size / cols, ch = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + cw * 0.24;
      const wy = r * ch + ch * 0.2;
      const ww = cw * 0.52, wh = ch * 0.48;
      const frame = kind === "brick" ? "#ece7dc" : "#4b4a48";
      // outer frame
      ctx.fillStyle = frame;
      ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
      // glass with sky reflection
      const grad = ctx.createLinearGradient(wx, wy, wx + ww * 0.6, wy + wh);
      grad.addColorStop(0, "#b7d2e2");
      grad.addColorStop(0.4, "#4f6d82");
      grad.addColorStop(1, "#22303c");
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);
      // curtain / blind on one side for variety
      if (rand(r * 7 + c * 13 + size) > 0.45) {
        ctx.fillStyle = "rgba(236,226,204,0.30)";
        ctx.fillRect(wx + ww * (0.55 + rand(r + c) * 0.2), wy, ww * 0.25, wh);
      }
      // inner top shadow
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(wx, wy, ww, 5);
      // mullions
      ctx.fillStyle = frame;
      ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      ctx.fillRect(wx, wy + wh * 0.42 - 2, ww, 4);
      // security grill (common in Kathmandu)
      if (kind === "plaster" && rand(r * 3 + c * 5) > 0.4) {
        ctx.strokeStyle = "rgba(35,35,35,0.55)";
        ctx.lineWidth = 1.2;
        for (let k = 1; k < 5; k++) {
          ctx.beginPath();
          ctx.moveTo(wx + (ww * k) / 5, wy);
          ctx.lineTo(wx + (ww * k) / 5, wy + wh);
          ctx.stroke();
        }
      }
      // sill + shadow
      ctx.fillStyle = kind === "brick" ? "#cfc6b7" : "#d8d3c6";
      ctx.fillRect(wx - 10, wy + wh + 6, ww + 20, 6);
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(wx - 10, wy + wh + 12, ww + 20, 5);
    }
    // floor band
    ctx.fillStyle = "rgba(0,0,0,0.10)";
    ctx.fillRect(0, (r + 1) * ch - 4, size, 4);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(0, (r + 1) * ch - 7, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRoofTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#d6d6d6";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    const g = 180 + Math.random() * 60;
    ctx.fillStyle = `rgba(${g},${g},${g},0.35)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  // weather stains
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = 8 + Math.random() * 30;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(70,70,65,0.22)");
    grad.addColorStop(1, "rgba(70,70,65,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

interface Chunk {
  positions: number[];
  normals: number[];
  colors: number[];
  uvs: number[];
  indices: number[];
  vi: number;
  roofIndices: number[];
  roofVi: number;
  roofPositions: number[];
  roofNormals: number[];
  roofColors: number[];
  roofUvs: number[];
}

interface ChunkEntry extends Chunk { key: string; style: FacadeStyle; }

export function buildBuildings(buildings: BuildingData[], terrain: Terrain): THREE.Group {
  const chunks = new Map<string, ChunkEntry>();
  const getChunk = (cx: number, cz: number, style: FacadeStyle) => {
    const key = `${cx},${cz},${style}`;
    let entry = chunks.get(key);
    if (!entry) {
      entry = {
        key, style,
        positions: [], normals: [], colors: [], uvs: [], indices: [], vi: 0,
        roofIndices: [], roofVi: 0, roofPositions: [], roofNormals: [], roofColors: [], roofUvs: [],
      };
      chunks.set(key, entry);
    }
    return { key, style, c: entry };
  };

  buildings.forEach((b, index) => {
    const xs = b.coords.map((c) => c[0]);
    const zs = b.coords.map((c) => c[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs);
    const minz = Math.min(...zs), maxz = Math.max(...zs);
    const cx = (minx + maxx) / 2;
    const cz = (minz + maxz) / 2;
    const w = Math.max(2, maxx - minx);
    const d = Math.max(2, maxz - minz);
    const h = Math.max(3, b.height || 9);
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const z0 = cz - d / 2, z1 = cz + d / 2;
    // follow the terrain: roof sits above the highest corner, walls reach below the lowest corner
    const hCorners = [
      terrain.heightAt(x0, z0), terrain.heightAt(x1, z0),
      terrain.heightAt(x0, z1), terrain.heightAt(x1, z1),
    ];
    const floorY = Math.max(...hCorners) + 0.15;
    const baseY = Math.min(...hCorners) - 1.2;
    const topY = floorY + h;

    const seed = (b.id || index) + index * 0.37;
    const isResidential = RESIDENTIAL_TYPES.has(b.type);
    const palette = isResidential ? RESIDENTIAL_COLORS : OTHER_COLORS;
    const style: FacadeStyle = rand(seed * 1.7) < 0.3 ? "brick" : "plaster";
    let col: [number, number, number];
    if (style === "brick") {
      const v = 0.86 + rand(seed * 2.3) * 0.2;
      col = [v, v * 0.98, v * 0.95];
    } else {
      col = palette[Math.floor(rand(seed * 3.1) * palette.length)];
      const j = 0.95 + rand(seed * 4.7) * 0.1;
      col = [col[0] * j, col[1] * j, col[2] * j];
    }

    const corners = [
      [x0, baseY, z0], [x1, baseY, z0], [x1, baseY, z1], [x0, baseY, z1],
      [x0, topY, z0], [x1, topY, z0], [x1, topY, z1], [x0, topY, z1],
    ];
    // walls: each face is ordered as bottom-left, top-left, top-right, bottom-right
    // so the triangle winding matches the outward normal.
    const walls: { idx: number[]; normal: [number, number, number]; uw: number }[] = [
      { idx: [0, 4, 5, 1], normal: [0, 0, -1], uw: w }, // front (-z)
      { idx: [3, 2, 6, 7], normal: [0, 0, 1], uw: w },  // back (+z)
      { idx: [0, 3, 7, 4], normal: [-1, 0, 0], uw: d }, // left
      { idx: [1, 5, 6, 2], normal: [1, 0, 0], uw: d },  // right
    ];
    const ck = getChunk(Math.floor(cx / CHUNK), Math.floor(cz / CHUNK), style).c;
    const tileW = 4.4; // metres per facade tile (2 windows)
    const tileH = 6.0; // metres per facade tile (2 floors)
    const vBottom = (baseY - floorY) / tileH;
    const vTop = h / tileH;
    for (const face of walls) {
      const i0 = ck.vi;
      const n = face.normal;
      for (let k = 0; k < 4; k++) {
        const p = corners[face.idx[k]];
        ck.positions.push(p[0], p[1], p[2]);
        ck.normals.push(n[0], n[1], n[2]);
        ck.colors.push(col[0], col[1], col[2]);
      }
      const ru = face.uw / tileW;
      ck.uvs.push(0, vBottom, 0, vTop, ru, vTop, ru, vBottom);
      ck.indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      ck.vi += 4;
    }
    // roof
    {
      const i0 = ck.roofVi;
      const metal = h <= 9 && rand(seed * 5.9) < 0.45;
      const roofCol = metal
        ? ROOF_COLORS[3 + Math.floor(rand(seed * 6.3) * 4)]
        : ROOF_COLORS[Math.floor(rand(seed * 6.9) * 3)];
      const roof = [4, 7, 6, 5]; // (x0,z0), (x0,z1), (x1,z1), (x1,z0)
      const roofUv = [[0, 0], [0, d / 5], [w / 5, d / 5], [w / 5, 0]];
      for (let k = 0; k < 4; k++) {
        const p = corners[roof[k]];
        ck.roofPositions.push(p[0], p[1], p[2]);
        ck.roofNormals.push(0, 1, 0);
        ck.roofColors.push(roofCol[0], roofCol[1], roofCol[2]);
        ck.roofUvs.push(roofUv[k][0], roofUv[k][1]);
      }
      ck.roofIndices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      ck.roofVi += 4;
    }
  });

  const group = new THREE.Group();
  const wallMats: Record<FacadeStyle, THREE.MeshStandardMaterial> = {
    plaster: new THREE.MeshStandardMaterial({ map: createFacadeTexture("plaster"), vertexColors: true, roughness: 0.86, metalness: 0.02 }),
    brick: new THREE.MeshStandardMaterial({ map: createFacadeTexture("brick"), vertexColors: true, roughness: 0.9, metalness: 0.02 }),
  };
  const roofMat = new THREE.MeshStandardMaterial({ map: createRoofTexture(), vertexColors: true, roughness: 0.82, metalness: 0.08 });
  for (const entry of chunks.values()) {
    const { key, style } = entry;
    const c = entry;
    const [cx, cz] = key.split(",").map(Number);
    const center = new THREE.Vector3(cx * CHUNK + CHUNK / 2, 0, cz * CHUNK + CHUNK / 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(c.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(c.normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(c.colors, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(c.uvs, 2));
    geo.setIndex(c.indices);
    const mesh = new THREE.Mesh(geo, wallMats[style]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.center = center;
    mesh.userData.chunkKey = key;
    group.add(mesh);
    if (c.roofIndices.length) {
      const rgeo = new THREE.BufferGeometry();
      rgeo.setAttribute("position", new THREE.Float32BufferAttribute(c.roofPositions, 3));
      rgeo.setAttribute("normal", new THREE.Float32BufferAttribute(c.roofNormals, 3));
      rgeo.setAttribute("color", new THREE.Float32BufferAttribute(c.roofColors, 3));
      rgeo.setAttribute("uv", new THREE.Float32BufferAttribute(c.roofUvs, 2));
      rgeo.setIndex(c.roofIndices);
      const rmesh = new THREE.Mesh(rgeo, roofMat);
      rmesh.castShadow = true;
      rmesh.receiveShadow = true;
      rmesh.userData.center = center;
      rmesh.userData.chunkKey = key + ":roof";
      group.add(rmesh);
    }
  }
  return group;
}
