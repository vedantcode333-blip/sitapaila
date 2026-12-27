import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface RoadData { coords: [number, number][]; }

export function buildStreetlights(roads: RoadData[], terrain: Terrain, scene: THREE.Scene): { lamps: THREE.InstancedMesh | null } {
  const positions: THREE.Matrix4[] = [];
  const lampPositions: THREE.Matrix4[] = [];
  const spacing = 40;
  for (const r of roads) {
    const pts = r.coords;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (segLen < 1) continue;
      const steps = Math.floor(segLen / spacing);
      for (let s = 1; s <= steps; s++) {
        const t = (s * spacing) / segLen;
        const x = p0[0] + (p1[0] - p0[0]) * t;
        const z = p0[1] + (p1[1] - p0[1]) * t;
        const y = terrain.heightAt(x, z);
        positions.push(new THREE.Matrix4().makeTranslation(x, y + 4, z));
        lampPositions.push(new THREE.Matrix4().makeTranslation(x, y + 8, z));
      }
    }
  }
  const poleGeo = new THREE.CylinderGeometry(0.15, 0.2, 8, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
  if (positions.length) {
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, positions.length);
    positions.forEach((m, i) => poles.setMatrixAt(i, m));
    poles.instanceMatrix.needsUpdate = true;
    scene.add(poles);
  }
  let lamps: THREE.InstancedMesh | null = null;
  if (lampPositions.length) {
    const lampGeo = new THREE.SphereGeometry(0.6, 8, 8);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xffeeaa, emissive: 0x443300 });
    lamps = new THREE.InstancedMesh(lampGeo, lampMat, lampPositions.length);
    lampPositions.forEach((m, i) => lamps!.setMatrixAt(i, m));
    lamps.instanceMatrix.needsUpdate = true;
    scene.add(lamps);
  }
  return { lamps };
}
