import * as THREE from "three";

export interface DemMeta {
  gridWidth: number;
  gridHeight: number;
  minX: number; maxX: number;
  minZ: number; maxZ: number;
  minElev: number; maxElev: number;
  resolutionM?: number;
}

function createGroundTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  // base grass / soil
  ctx.fillStyle = "#5d7a3c";
  ctx.fillRect(0, 0, size, size);
  // large soft patches of dry soil and darker grass
  const palette = ["#6e7f3f", "#4e6d33", "#7d7548", "#8a7c54", "#557237"];
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 20 + Math.random() * 70;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = palette[Math.floor(Math.random() * palette.length)];
    grad.addColorStop(0, c + "aa");
    grad.addColorStop(1, c + "00");
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // fine grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 28;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.6));
  }
  ctx.putImageData(img, 0, 0);

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const g = 90 + Math.random() * 80;
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

export class Terrain {
  mesh: THREE.Mesh;
  meta: DemMeta;
  heights: Float32Array;
  private w: number;
  private h: number;

  constructor(meta: DemMeta, heights: Float32Array) {
    this.meta = meta;
    this.heights = heights;
    this.w = meta.gridWidth;
    this.h = meta.gridHeight;
    const segX = this.w - 1;
    const segZ = this.h - 1;
    const positions = new Float32Array(this.w * this.h * 3);
    const colors = new Float32Array(this.w * this.h * 3);
    const uvs = new Float32Array(this.w * this.h * 2);
    const indices: number[] = [];
    const rangeX = meta.maxX - meta.minX;
    const rangeZ = meta.maxZ - meta.minZ;
    const tile = 34; // metres per texture tile
    const elevRange = meta.maxElev - meta.minElev || 1;
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const idx = j * this.w + i;
        const x = meta.minX + (i / segX) * rangeX;
        const z = meta.minZ + (j / segZ) * rangeZ;
        const y = heights[idx];
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        uvs[idx * 2] = x / tile;
        uvs[idx * 2 + 1] = z / tile;
        // slope from neighbouring heights for rock blending
        const hl = heights[j * this.w + Math.max(0, i - 1)];
        const hr = heights[j * this.w + Math.min(segX, i + 1)];
        const hd = heights[Math.max(0, j - 1) * this.w + i];
        const hu = heights[Math.min(segZ, j + 1) * this.w + i];
        const slope = Math.hypot(hr - hl, hu - hd) / (2 * (meta.resolutionM ?? 13.5));
        const t = (y - meta.minElev) / elevRange;
        const rock = Math.min(1, Math.max(0, (slope - 0.35) * 2.2));
        const dry = Math.min(1, Math.max(0, (t - 0.55) * 2));
        // vertex colour multiplies the ground texture
        const lush = 1 - 0.25 * rock;
        colors[idx * 3] = (0.95 + 0.22 * dry) * (1 - 0.3 * rock) + 0.08;
        colors[idx * 3 + 1] = (0.98 - 0.08 * dry) * lush;
        colors[idx * 3 + 2] = (0.85 - 0.22 * dry) * (1 - 0.35 * rock) + 0.05;
      }
    }
    for (let j = 0; j < segZ; j++) {
      for (let i = 0; i < segX; i++) {
        const a = j * this.w + i;
        const b = j * this.w + i + 1;
        const c = (j + 1) * this.w + i;
        const d = (j + 1) * this.w + i + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const { map, bump } = createGroundTextures();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.96, metalness: 0.0, flatShading: false,
      map, bumpMap: bump, bumpScale: 0.35,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
  }

  heightAt(x: number, z: number): number {
    const m = this.meta;
    const segX = this.w - 1;
    const segZ = this.h - 1;
    const rangeX = m.maxX - m.minX;
    const rangeZ = m.maxZ - m.minZ;
    const u = (x - m.minX) / rangeX;
    const v = (z - m.minZ) / rangeZ;
    if (u < 0 || u > 1 || v < 0 || v > 1) return m.minElev;
    const i = Math.min(segX - 1, Math.floor(u * segX));
    const j = Math.min(segZ - 1, Math.floor(v * segZ));
    const fu = u * segX - i;
    const fv = v * segZ - j;
    const h00 = this.heights[j * this.w + i];
    const h10 = this.heights[j * this.w + i + 1];
    const h01 = this.heights[(j + 1) * this.w + i];
    const h11 = this.heights[(j + 1) * this.w + i + 1];
    // Match the triangulation used by the terrain mesh (diagonal b-c).
    // Bilinear interpolation would not match the rendered surface.
    if (fu + fv <= 1) {
      return h00 + (h10 - h00) * fu + (h01 - h00) * fv;
    }
    return h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
  }
}
