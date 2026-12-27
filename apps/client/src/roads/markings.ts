import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface RoadData { coords: [number, number][]; highway: string; }

export function buildRoadMarkings(roads: RoadData[], terrain: Terrain): THREE.Mesh {
  const positions: number[] = [];
  const spacing = 6;
  for (const r of roads) {
    const pts = r.coords;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const steps = Math.floor(segLen / spacing);
      for (let s = 0; s <= steps; s++) {
        const t = (s * spacing) / segLen;
        if (t > 1) break;
        const x = p0[0] + (p1[0] - p0[0]) * t;
        const z = p0[1] + (p1[1] - p0[1]) * t;
        const y = terrain.heightAt(x, z) + 0.12;
        // small box along segment direction
        const dx = p1[0] - p0[0];
        const dz = p1[1] - p0[1];
        const ang = Math.atan2(dx, dz);
        const m = new THREE.Matrix4();
        m.makeRotationY(ang);
        m.setPosition(x, y, z);
        // store as 4 vertices? Instead push a small box via helper: use cylinder? We'll approximate with a flat box by adding to a merged geometry using a sub-mesh later.
        positions.push(x, y, z, ang);
      }
    }
  }
  // Build instanced thin boxes for markings
  const geo = new THREE.BoxGeometry(0.2, 0.05, 2.5);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, positions.length / 4);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < positions.length; i += 4) {
    dummy.position.set(positions[i], positions[i + 1], positions[i + 2]);
    dummy.rotation.y = positions[i + 3];
    dummy.updateMatrix();
    mesh.setMatrixAt(i / 4, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh as unknown as THREE.Mesh;
}
