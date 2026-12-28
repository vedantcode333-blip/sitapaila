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
  const treeTransforms: { m: THREE.Matrix4; x: number; y: number; z: number; s: number; tint: THREE.Color }[] = [];
  const shrubTransforms: { m: THREE.Matrix4; tint: THREE.Color }[] = [];

  for (const area of areas) {
    const xs = area.coords.map((c) => c[0]);
    const zs = area.coords.map((c) => c[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs);
    const minz = Math.min(...zs), maxz = Math.max(...zs);
    const isTree = area.type === "wood" || area.type === "forest";
    const density = isTree ? 0.0007 : 0.0012;
    const areaSize = (maxx - minx) * (maxz - minz);
    const count = Math.min(650, Math.max(5, Math.floor(areaSize * density)));
    for (let i = 0; i < count; i++) {
      const x = minx + Math.random() * (maxx - minx);
      const z = minz + Math.random() * (maxz - minz);
      if (!pointInPoly(x, z, area.coords)) continue;
      const y = terrain.heightAt(x, z);
      const s = 0.7 + Math.random() * 0.8;
      if (isTree) {
        const m = new THREE.Matrix4();
        m.makeScale(s, s, s);
        m.setPosition(x, y, z);
        const g = 0.8 + Math.random() * 0.35;
        treeTransforms.push({ m, x, y, z, s, tint: new THREE.Color(0.62 * g, 0.95 * g, 0.5 * g) });
      } else {
        const m = new THREE.Matrix4();
        m.makeScale(s * 0.8, s * 0.65, s * 0.8);
        m.setPosition(x, y + 0.8 * s, z);
        const g = 0.85 + Math.random() * 0.3;
        shrubTransforms.push({ m, tint: new THREE.Color(0.7 * g, 1.0 * g, 0.55 * g) });
      }
    }
  }

  if (treeTransforms.length) {
    const n = treeTransforms.length;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.4, 6);
    trunkGeo.translate(0, 1.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.95 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    trunks.castShadow = true;
    trunks.receiveShadow = true;

    const lowerGeo = new THREE.ConeGeometry(2.0, 4.2, 8);
    lowerGeo.translate(0, 3.6, 0);
    const upperGeo = new THREE.ConeGeometry(1.4, 3.4, 8);
    upperGeo.translate(0, 6.2, 0);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
    const lower = new THREE.InstancedMesh(lowerGeo, leafMat, n);
    const upper = new THREE.InstancedMesh(upperGeo, leafMat, n);
    lower.castShadow = true; lower.receiveShadow = true;
    upper.castShadow = true; upper.receiveShadow = true;

    treeTransforms.forEach((t, i) => {
      trunks.setMatrixAt(i, t.m);
      lower.setMatrixAt(i, t.m);
      upper.setMatrixAt(i, t.m);
      lower.setColorAt(i, t.tint);
      upper.setColorAt(i, new THREE.Color(t.tint.r * 1.08, t.tint.g * 1.06, t.tint.b * 1.02));
    });
    if (lower.instanceColor) lower.instanceColor.needsUpdate = true;
    if (upper.instanceColor) upper.instanceColor.needsUpdate = true;
    scene.add(trunks, lower, upper);
  }
  if (shrubTransforms.length) {
    const n = shrubTransforms.length;
    const shrubGeo = new THREE.IcosahedronGeometry(1.5, 1);
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const im = new THREE.InstancedMesh(shrubGeo, shrubMat, n);
    im.castShadow = true;
    im.receiveShadow = true;
    shrubTransforms.forEach((s, i) => {
      im.setMatrixAt(i, s.m);
      im.setColorAt(i, s.tint);
    });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    scene.add(im);
  }
}
