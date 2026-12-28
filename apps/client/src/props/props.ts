import * as THREE from "three";
import { Terrain } from "../terrain/terrain";
import { RoadData, buildRoadRibbons } from "../roads/roads";

/** Streetlights stand on the road edge with an arm over the carriageway. */
export function buildStreetlights(roads: RoadData[], terrain: Terrain, scene: THREE.Scene): { lamps: THREE.InstancedMesh | null } {
  const poleM: THREE.Matrix4[] = [];
  const armM: THREE.Matrix4[] = [];
  const lampM: THREE.Matrix4[] = [];
  const spacing = 46;
  const poleH = 7.2;
  const ribbons = buildRoadRibbons(roads, terrain);
  let sideFlip = 0;
  for (const rb of ribbons) {
    if (rb.road.highway === "service") continue;
    const pts = rb.pts;
    if (pts.length < 2) continue;
    let acc = 0;
    let nextAt = spacing * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      if (segLen < 0.01) continue;
      while (acc + segLen >= nextAt) {
        const t = (nextAt - acc) / segLen;
        const x = p0.x + (p1.x - p0.x) * t, z = p0.z + (p1.z - p0.z) * t;
        let nx = p0.nx + (p1.nx - p0.nx) * t, nz = p0.nz + (p1.nz - p0.nz) * t;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        const side = sideFlip++ % 2 === 0 ? 1 : -1;
        // pole stands 0.8 m off the asphalt edge
        const px = x + nx * side * (rb.hw + 0.8);
        const pz = z + nz * side * (rb.hw + 0.8);
        const py = terrain.heightAt(px, pz);
        // arm points back over the road
        const dirX = -nx * side, dirZ = -nz * side;
        const ang = Math.atan2(dirX, dirZ);
        poleM.push(new THREE.Matrix4().makeTranslation(px, py + poleH / 2, pz));
        const am = new THREE.Matrix4().makeRotationY(ang);
        am.setPosition(px + dirX * 0.85, py + poleH - 0.1, pz + dirZ * 0.85);
        armM.push(am);
        lampM.push(new THREE.Matrix4().makeTranslation(px + dirX * 1.7, py + poleH - 0.22, pz + dirZ * 1.7));
        nextAt += spacing;
      }
      acc += segLen;
    }
  }

  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow = true) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = shadow;
    scene.add(im);
    return im;
  };
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3c4147, roughness: 0.6, metalness: 0.45 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0x3c4147, roughness: 0.6, metalness: 0.45 });
  mk(new THREE.CylinderGeometry(0.07, 0.11, poleH, 8), poleMat, poleM);
  mk(new THREE.BoxGeometry(0.07, 0.07, 1.7), armMat, armM);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2c4, emissive: 0x443300, roughness: 0.4, metalness: 0.1 });
  const lamps = mk(new THREE.BoxGeometry(0.52, 0.11, 0.26), lampMat, lampM, false) as THREE.InstancedMesh | null;
  return { lamps };
}
