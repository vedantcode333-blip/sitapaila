import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface RoadData { coords: [number, number][]; highway: string; }

function widthFor(h: string): number {
  if (h === "motorway" || h === "trunk") return 12;
  if (h === "primary") return 9;
  if (h === "secondary") return 7;
  if (h === "tertiary") return 6;
  if (h === "residential" || h === "living_street") return 4.5;
  return 5;
}

export function buildRoadMarkings(roads: RoadData[], terrain: Terrain): THREE.Group {
  const group = new THREE.Group();
  const center: { x: number; y: number; z: number; ang: number; len: number; yellow: boolean }[] = [];
  const edges: { x: number; y: number; z: number; ang: number; len: number }[] = [];
  const spacing = 8;
  for (const r of roads) {
    const w = widthFor(r.highway);
    const hw = w / 2;
    const isMajor = r.highway === "motorway" || r.highway === "trunk" || r.highway === "primary" || r.highway === "secondary";
    const isRoad = isMajor || r.highway === "tertiary";
    if (!isRoad) continue;
    const pts = r.coords;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.5) continue;
      const ang = Math.atan2(dx, dz);
      const nx = -dz / segLen, nz = dx / segLen;
      // dashed centre line for major roads, solid centre for tertiary
      if (isMajor) {
        const steps = Math.floor(segLen / spacing);
        for (let s = 0; s < steps; s++) {
          const t = (s * spacing + spacing * 0.35) / segLen;
          if (t > 1) break;
          const x = p0[0] + dx * t, z = p0[1] + dz * t;
          center.push({ x, y: terrain.heightAt(x, z) + 0.17, z, ang, len: 3.2, yellow: w >= 7 });
        }
      } else {
        const x = (p0[0] + p1[0]) / 2, z = (p0[1] + p1[1]) / 2;
        edges.push({ x, y: terrain.heightAt(x, z) + 0.16, z, ang, len: segLen });
      }
      // edge lines on every major or tertiary road
      if (w >= 6) {
        const off = hw - 0.32;
        for (const sign of [-1, 1]) {
          const x = (p0[0] + p1[0]) / 2 + nx * off * sign;
          const z = (p0[1] + p1[1]) / 2 + nz * off * sign;
          edges.push({ x, y: terrain.heightAt(x, z) + 0.16, z, ang, len: segLen });
        }
      }
    }
  }
  const dummy = new THREE.Object3D();
  const build = (items: { x: number; y: number; z: number; ang: number; len: number; yellow?: boolean }[], width: number, height: number) => {
    if (!items.length) return;
    const white = items.filter((i) => !i.yellow);
    const yellow = items.filter((i) => i.yellow);
    for (const [list, color] of [[white, 0xf2f2ee], [yellow, 0xf2c230]] as const) {
      if (!list.length) continue;
      const geo = new THREE.BoxGeometry(width, height, 1);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0 });
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.ang, 0);
        dummy.scale.set(1, 1, it.len);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  };
  build(center, 0.16, 0.02);
  build(edges, 0.13, 0.02);
  return group;
}
