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
  ctx.fillStyle = "#55613c";
  ctx.fillRect(0, 0, size, size);
  // large soft patches of dry soil and darker grass
  const palette = ["#5c6a3f", "#42562e", "#6b6648", "#756d4e", "#4a5d35"];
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

/** True when (x, z) is inside a simple polygon (even-odd rule). */
export function pointInPolygon(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** Shortest distance from a point to a polygon outline. Zero inside the polygon. */
export function distanceToPolygon(x: number, z: number, poly: [number, number][]): number {
  if (pointInPolygon(x, z, poly)) return 0;
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j]![0], az = poly[j]![1], bx = poly[i]![0], bz = poly[i]![1];
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/**
 * Level the ground inside a site polygon to targetY, and blend back to the old
 * height over `blend` metres outside it. Call this on the raw heights BEFORE the
 * Terrain mesh is built, so the mesh, physics and heightAt all use the flat ground.
 */
export function flattenGround(
  heights: Float32Array,
  meta: DemMeta,
  polygon: [number, number][],
  targetY: number,
  blend: number,
): void {
  const segX = meta.gridWidth - 1, segZ = meta.gridHeight - 1;
  const rangeX = meta.maxX - meta.minX, rangeZ = meta.maxZ - meta.minZ;
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  for (const p of polygon) {
    minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]);
    minz = Math.min(minz, p[1]); maxz = Math.max(maxz, p[1]);
  }
  const i0 = Math.max(0, Math.floor(((minx - blend - meta.minX) / rangeX) * segX));
  const i1 = Math.min(segX, Math.ceil(((maxx + blend - meta.minX) / rangeX) * segX));
  const j0 = Math.max(0, Math.floor(((minz - blend - meta.minZ) / rangeZ) * segZ));
  const j1 = Math.min(segZ, Math.ceil(((maxz + blend - meta.minZ) / rangeZ) * segZ));
  for (let j = j0; j <= j1; j++) {
    const z = meta.minZ + (j / segZ) * rangeZ;
    for (let i = i0; i <= i1; i++) {
      const x = meta.minX + (i / segX) * rangeX;
      const d = distanceToPolygon(x, z, polygon);
      if (d >= blend) continue;
      let w = 1;
      if (d > 0) { const t = 1 - d / blend; w = t * t * (3 - 2 * t); }
      const idx = j * meta.gridWidth + i;
      const h = heights[idx]!;
      heights[idx] = h + (targetY - h) * w;
    }
  }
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
    const tile = 16; // metres per texture tile: more detail up close, less flat green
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
        // large-scale mottling so the grass is not a flat colour
        const n1 = Math.sin(x * 0.071 + z * 0.113) * 0.5 + Math.sin(x * 0.211 - z * 0.173 + 1.7) * 0.3 + Math.sin(x * 0.031 - z * 0.043 + 4.2) * 0.2;
        const mott = 1 + n1 * 0.14;
        colors[idx * 3] *= mott;
        colors[idx * 3 + 1] *= mott;
        colors[idx * 3 + 2] *= mott;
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

  /**
   * Tint the ground under built-up areas to dusty earth, so towns do not look like a green lawn.
   */
  applyUrbanTint(buildings: { coords: [number, number][] }[]): void {
    const m = this.meta;
    const segX = this.w - 1;
    const segZ = this.h - 1;
    const rangeX = m.maxX - m.minX;
    const rangeZ = m.maxZ - m.minZ;
    const mask = new Uint8Array(this.w * this.h);
    for (const b of buildings) {
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      for (const c of b.coords) {
        if (c[0] < minx) minx = c[0];
        if (c[0] > maxx) maxx = c[0];
        if (c[1] < minz) minz = c[1];
        if (c[1] > maxz) maxz = c[1];
      }
      if (!isFinite(minx)) continue;
      const i0 = Math.max(0, Math.floor(((minx - m.minX) / rangeX) * segX) - 1);
      const i1 = Math.min(segX, Math.ceil(((maxx - m.minX) / rangeX) * segX) + 1);
      const j0 = Math.max(0, Math.floor(((minz - m.minZ) / rangeZ) * segZ) - 1);
      const j1 = Math.min(segZ, Math.ceil(((maxz - m.minZ) / rangeZ) * segZ) + 1);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) mask[j * this.w + i] = 1;
      }
    }
    // soften the mask so the colour change is not blocky on the ~13.5 m terrain grid
    const weights = new Float32Array(this.w * this.h);
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        let sum = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj; if (jj < 0 || jj >= this.h) continue;
          for (let di = -1; di <= 1; di++) {
            const ii = i + di; if (ii < 0 || ii >= this.w) continue;
            sum += mask[jj * this.w + ii]; n++;
          }
        }
        weights[j * this.w + i] = sum / n;
      }
    }
    const colorAttr = this.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    // target multiplier turns the green grass texture into dusty earth
    const tr = 2.0, tg = 1.42, tb = 1.72;
    for (let k = 0; k < weights.length; k++) {
      const f = weights[k] * 0.85;
      if (f <= 0) continue;
      arr[k * 3] = arr[k * 3] * (1 - f) + tr * f;
      arr[k * 3 + 1] = arr[k * 3 + 1] * (1 - f) + tg * f;
      arr[k * 3 + 2] = arr[k * 3 + 2] * (1 - f) + tb * f;
    }
    colorAttr.needsUpdate = true;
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
