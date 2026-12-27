import * as THREE from "three";

export interface DemMeta {
  gridWidth: number;
  gridHeight: number;
  minX: number; maxX: number;
  minZ: number; maxZ: number;
  minElev: number; maxElev: number;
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
    const indices: number[] = [];
    const rangeX = meta.maxX - meta.minX;
    const rangeZ = meta.maxZ - meta.minZ;
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const idx = j * this.w + i;
        const x = meta.minX + (i / segX) * rangeX;
        const z = meta.minZ + (j / segZ) * rangeZ;
        const y = heights[idx];
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        // vertex color by elevation
        const t = (y - meta.minElev) / (meta.maxElev - meta.minElev || 1);
        colors[idx * 3] = 0.25 + 0.15 * t;
        colors[idx * 3 + 1] = 0.45 + 0.25 * t;
        colors[idx * 3 + 2] = 0.2;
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
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, flatShading: false });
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
    return (h00 * (1 - fu) + h10 * fu) * (1 - fv) + (h01 * (1 - fu) + h11 * fu) * fv;
  }
}
