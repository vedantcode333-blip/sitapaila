import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface VegArea { type: string; coords: [number, number][]; }

function pointInPoly(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const intersect = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildVegetation(areas: VegArea[], terrain: Terrain, scene: THREE.Scene): void {
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27 });
  const treeGeo = new THREE.ConeGeometry(2, 8, 8);
  const shrubGeo = new THREE.SphereGeometry(1.5, 8, 8);
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x4a7c3f });

  const treeTransforms: THREE.Matrix4[] = [];
  const shrubTransforms: THREE.Matrix4[] = [];

  for (const area of areas) {
    const xs = area.coords.map((c) => c[0]);
    const zs = area.coords.map((c) => c[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs);
    const minz = Math.min(...zs), maxz = Math.max(...zs);
    const isTree = area.type === "wood" || area.type === "forest";
    const density = isTree ? 0.0005 : 0.001;
    const areaSize = (maxx - minx) * (maxz - minz);
    const count = Math.min(500, Math.max(5, Math.floor(areaSize * density)));
    for (let i = 0; i < count; i++) {
      const x = minx + Math.random() * (maxx - minx);
      const z = minz + Math.random() * (maxz - minz);
      if (!pointInPoly(x, z, area.coords)) continue;
      const y = terrain.heightAt(x, z);
      const m = new THREE.Matrix4();
      const s = 0.8 + Math.random() * 0.6;
      m.makeScale(s, s, s);
      m.setPosition(x, y + (isTree ? 4 * s : 1.5 * s), z);
      if (isTree) treeTransforms.push(m); else shrubTransforms.push(m);
    }
  }

  if (treeTransforms.length) {
    const im = new THREE.InstancedMesh(treeGeo, treeMat, treeTransforms.length);
    im.castShadow = true;
    treeTransforms.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
  }
  if (shrubTransforms.length) {
    const im = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubTransforms.length);
    shrubTransforms.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
  }
}
