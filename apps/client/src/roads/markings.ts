import * as THREE from "three";
import { Terrain } from "../terrain/terrain";
import { RoadData, buildRoadRibbons, RibbonPoint } from "./roads";

/**
 * Lane markings built from the same ribbon samples as the road mesh, so every
 * line stays on the asphalt and follows the terrain.
 */
export function buildRoadMarkings(roads: RoadData[], terrain: Terrain): THREE.Group {
  const group = new THREE.Group();
  const whitePos: number[] = [];
  const whiteIdx: number[] = [];
  const yellowPos: number[] = [];
  const yellowIdx: number[] = [];
  const dashes: { x: number; y: number; z: number; ang: number; len: number }[] = [];
  const ribbons = buildRoadRibbons(roads, terrain);
  const LIFT = 0.035;

  // point on the road surface at fraction f toward one edge (side +1 = left/+normal, -1 = right)
  // and lateral offset lat (metres along the road normal)
  const pointAt = (p: RibbonPoint, side: number, f: number, lat: number): [number, number, number] => {
    const ex = side > 0 ? p.lx : p.rx;
    const ey = side > 0 ? p.ly : p.ry;
    const ez = side > 0 ? p.lz : p.rz;
    const x = p.x + (ex - p.x) * f + p.nx * lat;
    const z = p.z + (ez - p.z) * f + p.nz * lat;
    const y = p.cy + (ey - p.cy) * f + LIFT;
    return [x, y, z];
  };
  const addQuad = (pos: number[], idx: number[], a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]) => {
    const i0 = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  };
  // ribbon strip around a centre line offset: helper adds quads between consecutive samples
  const addStrip = (pos: number[], idx: number[], pts: RibbonPoint[], at: (p: RibbonPoint) => { l: [number, number, number]; r: [number, number, number] }) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = at(pts[i]), b = at(pts[i + 1]);
      addQuad(pos, idx, a.l, b.l, b.r, a.r);
    }
  };

  for (const rb of ribbons) {
    const hw = rb.hw;
    const h = rb.road.highway;
    const major = h === "primary" || h === "secondary" || h === "trunk" || h === "primary_link" || h === "secondary_link" || h === "trunk_link";
    const tertiary = h === "tertiary" || h === "tertiary_link";
    if (!major && !tertiary) continue;
    const pts = rb.pts;

    // solid white edge lines
    if (hw * 2 >= 6) {
      const f = (hw - 0.3) / hw;
      for (const side of [-1, 1]) {
        addStrip(whitePos, whiteIdx, pts, (p) => ({
          l: pointAt(p, side, f, 0.07),
          r: pointAt(p, side, f, -0.07),
        }));
      }
    }

    if (tertiary) {
      // solid centre line for tertiary roads
      addStrip(whitePos, whiteIdx, pts, (p) => ({
        l: pointAt(p, 1, 0, 0.07),
        r: pointAt(p, 1, 0, -0.07),
      }));
    } else {
      // dashed yellow centre line for major roads
      const spacing = 9;
      const dashLen = 3.2;
      let acc = 0;
      let nextAt = 1.5;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
        if (segLen < 0.01) continue;
        while (acc + segLen >= nextAt) {
          const t = (nextAt - acc) / segLen;
          const x = p0.x + (p1.x - p0.x) * t, z = p0.z + (p1.z - p0.z) * t;
          dashes.push({ x, y: terrain.heightAt(x, z) + 0.1 + LIFT + 0.02, z, ang: Math.atan2(p1.x - p0.x, p1.z - p0.z), len: dashLen });
          nextAt += spacing;
        }
        acc += segLen;
      }
    }
  }

  const makeMesh = (pos: number[], idx: number[], color: number) => {
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  makeMesh(whitePos, whiteIdx, 0xe8e8e2);
  makeMesh(yellowPos, yellowIdx, 0xf2c230);

  if (dashes.length) {
    const geo = new THREE.BoxGeometry(0.15, 0.02, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.6, metalness: 0 });
    const mesh = new THREE.InstancedMesh(geo, mat, dashes.length);
    const dummy = new THREE.Object3D();
    dashes.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.ang, 0);
      dummy.scale.set(1, 1, d.len);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
