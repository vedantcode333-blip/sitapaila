import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

export interface RoadData { id: number; highway: string; name?: string; coords: [number, number][]; }

const CHUNK = 200;

/** Road classes that cars can drive on. Footways, steps and paths are not drawn as asphalt. */
export const DRIVABLE_HIGHWAYS = new Set([
  "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link",
  "tertiary", "tertiary_link", "residential", "unclassified", "living_street", "service",
]);

export function roadWidth(h: string): number {
  if (h === "motorway" || h === "trunk" || h === "trunk_link") return 12;
  if (h === "primary" || h === "primary_link") return 9;
  if (h === "secondary" || h === "secondary_link") return 7;
  if (h === "tertiary" || h === "tertiary_link") return 6;
  if (h === "residential" || h === "living_street") return 4.5;
  if (h === "service") return 3.8;
  return 5;
}

export interface SpawnPoint { x: number; z: number; yaw: number; }

/** One road centre-line segment with the half width of the asphalt at that road. */
export interface RoadSeg { ax: number; az: number; bx: number; bz: number; half: number; }
export interface RoadSegGrid { cell: number; cells: Map<string, RoadSeg[]>; }

/** Bucket every drivable road segment into square cells, so a building can look at its own area only. */
export function buildRoadSegGrid(roads: RoadData[], cell = 40): RoadSegGrid {
  const cells = new Map<string, RoadSeg[]>();
  for (const r of roads) {
    if (!DRIVABLE_HIGHWAYS.has(r.highway) || !Array.isArray(r.coords)) continue;
    const half = roadWidth(r.highway) / 2;
    for (let i = 1; i < r.coords.length; i++) {
      const a = r.coords[i - 1], b = r.coords[i];
      if (!a || !b) continue;
      const seg: RoadSeg = { ax: a[0], az: a[1], bx: b[0], bz: b[1], half };
      const pad = half + 0.5;
      const gx0 = Math.floor((Math.min(a[0], b[0]) - pad) / cell);
      const gx1 = Math.floor((Math.max(a[0], b[0]) + pad) / cell);
      const gz0 = Math.floor((Math.min(a[1], b[1]) - pad) / cell);
      const gz1 = Math.floor((Math.max(a[1], b[1]) + pad) / cell);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = gx + "," + gz;
          let arr = cells.get(k);
          if (!arr) { arr = []; cells.set(k, arr); }
          arr.push(seg);
        }
      }
    }
  }
  return { cell, cells };
}

/** Shortest distance from a point to a box outline (0 inside the box). */
function pointBoxDist(x: number, z: number, minx: number, minz: number, maxx: number, maxz: number): number {
  const dx = Math.max(minx - x, 0, x - maxx);
  const dz = Math.max(minz - z, 0, z - maxz);
  return Math.hypot(dx, dz);
}

/**
 * Free space between a building box and the edge of the nearest asphalt.
 * A negative value means the box reaches over the road surface.
 */
export function distanceToRoadEdge(grid: RoadSegGrid, minx: number, minz: number, maxx: number, maxz: number): number {
  let best = Infinity;
  const { cell, cells } = grid;
  const gx0 = Math.floor(minx / cell), gx1 = Math.floor(maxx / cell);
  const gz0 = Math.floor(minz / cell), gz1 = Math.floor(maxz / cell);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const arr = cells.get(gx + "," + gz);
      if (!arr) continue;
      for (const s of arr) {
        // sample the segment; enough for a box test on short OSM segments
        for (let k = 0; k <= 4; k++) {
          const t = k / 4;
          const px = s.ax + (s.bx - s.ax) * t;
          const pz = s.az + (s.bz - s.az) * t;
          const d = pointBoxDist(px, pz, minx, minz, maxx, maxz) - s.half;
          if (d < best) best = d;
        }
      }
    }
  }
  return best;
}

/**
 * Choose a start point on a main road. Prefer a point near the map centre that
 * has free space around it, so the car does not start inside a building.
 */
export function pickSpawnPoint(roads: RoadData[], buildings: { coords: [number, number][] }[]): SpawnPoint {
  const cell = 50;
  const grid = new Map<string, [number, number, number, number][]>();
  for (const b of buildings) {
    let minx = Infinity, minz = Infinity, maxx = -Infinity, maxz = -Infinity;
    for (const c of b.coords) {
      if (c[0] < minx) minx = c[0];
      if (c[0] > maxx) maxx = c[0];
      if (c[1] < minz) minz = c[1];
      if (c[1] > maxz) maxz = c[1];
    }
    if (!isFinite(minx)) continue;
    for (let gx = Math.floor(minx / cell); gx <= Math.floor(maxx / cell); gx++) {
      for (let gz = Math.floor(minz / cell); gz <= Math.floor(maxz / cell); gz++) {
        const k = gx + "," + gz;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push([minx, minz, maxx, maxz]);
      }
    }
  }
  const clearance = (x: number, z: number): number => {
    let best = Infinity;
    const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = grid.get(gx + dx + "," + (gz + dz));
        if (!arr) continue;
        for (const box of arr) {
          const ddx = Math.max(box[0] - x, 0, x - box[2]);
          const ddz = Math.max(box[1] - z, 0, z - box[3]);
          const d = Math.hypot(ddx, ddz);
          if (d < best) best = d;
        }
      }
    }
    return best;
  };
  let best: SpawnPoint | null = null;
  let bestScore = Infinity;
  for (const r of roads) {
    if (r.highway !== "primary" && r.highway !== "secondary" && r.highway !== "tertiary") continue;
    const pts = r.coords;
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0], z = pts[i][1];
      const distOrigin = Math.hypot(x, z);
      if (distOrigin > 1200) continue;
      const cl = clearance(x, z);
      if (cl < 8) continue;
      const a = pts[Math.max(0, i - 1)], b2 = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b2[0] - a[0], dz = b2[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 4) continue;
      const score = distOrigin - cl * 1.5;
      if (score < bestScore) {
        bestScore = score;
        best = { x, z, yaw: Math.atan2(-dx / len, -dz / len) };
      }
    }
  }
  if (best) return leftLane(best);
  for (const r of roads) {
    if (!DRIVABLE_HIGHWAYS.has(r.highway) || r.coords.length < 2) continue;
    const a = r.coords[0], b2 = r.coords[1];
    return leftLane({ x: a[0], z: a[1], yaw: Math.atan2(-(b2[0] - a[0]), -(b2[1] - a[1])) });
  }
  return { x: 0, z: 0, yaw: 0 };
}

/** Nepal drives on the left: shift the start point 1.6 m left of the centre line. */
function leftLane(p: SpawnPoint): SpawnPoint {
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const lx = fz, lz = -fx;
  return { x: p.x + lx * 1.6, z: p.z + lz * 1.6, yaw: p.yaw };
}

/** One cross-section sample of a road ribbon. Left is +normal, right is -normal. */
export interface RibbonPoint {
  x: number; z: number; cy: number;
  lx: number; ly: number; lz: number;
  rx: number; ry: number; rz: number;
  nx: number; nz: number;
  v: number;
}
export interface RoadRibbon { road: RoadData; hw: number; pts: RibbonPoint[]; }

const ROAD_LIFT = 0.12;

/** Subdivide long OSM segments so the road follows the terrain grid instead of cutting under it. */
function resampleRoad(coords: [number, number][], maxStep: number): [number, number][] {
  const out: [number, number][] = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.01) continue;
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Build the road ribbon samples once; roads and lane markings share them so lines stay on the asphalt. */
export function buildRoadRibbons(roads: RoadData[], terrain: Terrain): RoadRibbon[] {
  const ribbons: RoadRibbon[] = [];
  for (const r of roads) {
    if (!DRIVABLE_HIGHWAYS.has(r.highway)) continue;
    if (r.coords.length < 2) continue;
    const major = r.highway === "primary" || r.highway === "secondary" || r.highway === "tertiary" || r.highway === "trunk" || r.highway.endsWith("_link");
    const pts = resampleRoad(r.coords, major ? 3 : 5);
    if (pts.length < 2) continue;
    const hw = roadWidth(r.highway) / 2;
    const samples: RibbonPoint[] = [];
    let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0], dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      const lx = p[0] + nx * hw, lz = p[1] + nz * hw;
      const rx = p[0] - nx * hw, rz = p[1] - nz * hw;
      samples.push({
        x: p[0], z: p[1], cy: terrain.heightAt(p[0], p[1]) + ROAD_LIFT,
        lx, ly: terrain.heightAt(lx, lz) + ROAD_LIFT, lz,
        rx, ry: terrain.heightAt(rx, rz) + ROAD_LIFT, rz,
        nx, nz, v: dist / 12,
      });
    }
    ribbons.push({ road: r, hw, pts: samples });
  }
  return ribbons;
}

function createAsphaltTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#2a2a2c";
  ctx.fillRect(0, 0, size, size);
  // coarse aggregate
  for (let i = 0; i < 26000; i++) {
    const g = 28 + Math.random() * 46;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const s = 1 + Math.random() * 2.2;
    ctx.fillStyle = `rgba(${g},${g},${g + 2},0.7)`;
    ctx.fillRect(x, y, s, s);
  }
  // patched repairs
  for (let i = 0; i < 7; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    ctx.fillStyle = `rgba(${18 + Math.random() * 20},${18 + Math.random() * 20},${20 + Math.random() * 20},0.35)`;
    ctx.fillRect(x, y, 30 + Math.random() * 90, 18 + Math.random() * 60);
  }
  // fine cracks
  ctx.strokeStyle = "rgba(12,12,14,0.55)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 22; i++) {
    let x = Math.random() * size, y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (Math.random() - 0.5) * 36;
      y += (Math.random() - 0.5) * 36;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // lighter worn wheel bands along the road (u across width)
  const band = ctx.createLinearGradient(0, 0, size, 0);
  band.addColorStop(0.0, "rgba(70,70,72,0.25)");
  band.addColorStop(0.2, "rgba(60,60,62,0.18)");
  band.addColorStop(0.5, "rgba(20,20,22,0.20)");
  band.addColorStop(0.8, "rgba(60,60,62,0.18)");
  band.addColorStop(1.0, "rgba(70,70,72,0.25)");
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 30000; i++) {
    const g = 90 + Math.random() * 90;
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

export function buildRoads(roads: RoadData[], terrain: Terrain): THREE.Group {
  const ribbons = buildRoadRibbons(roads, terrain);
  const chunks = new Map<string, { verts: number[]; uvs: number[]; idxs: number[]; v: number }>();
  const getChunk = (cx: number, cz: number) => {
    const key = `${Math.floor(cx / CHUNK)},${Math.floor(cz / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, { verts: [], uvs: [], idxs: [], v: 0 });
    return { key, c: chunks.get(key)! };
  };

  for (const rb of ribbons) {
    const pts = rb.pts;
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
    const { c } = getChunk(cx, cz);
    const v0 = c.v;
    const wide = rb.hw * 2 >= 6;
    for (let i = 0; i < pts.length; i++) {
      const s = pts[i];
      if (wide) {
        // left, centre and right columns so wide roads hug the terrain across their width
        c.verts.push(s.lx, s.ly, s.lz, s.x, s.cy, s.z, s.rx, s.ry, s.rz);
        c.uvs.push(0, s.v, 0.5, s.v, 1, s.v);
      } else {
        c.verts.push(s.lx, s.ly, s.lz, s.rx, s.ry, s.rz);
        c.uvs.push(0, s.v, 1, s.v);
      }
    }
    const cols = wide ? 3 : 2;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = v0 + i * cols, b = a + 1;
      const d = a + cols, e = d + 1;
      if (wide) {
        const c2 = a + 2, f = d + 2;
        c.idxs.push(a, d, b, b, d, e, b, e, c2, c2, e, f);
      } else {
        c.idxs.push(a, d, b, b, d, e);
      }
    }
    c.v += pts.length * cols;
  }

  const { map, bump } = createAsphaltTextures();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.92, metalness: 0.02,
    map, bumpMap: bump, bumpScale: 0.04,
  });
  const group = new THREE.Group();
  for (const [key, c] of chunks) {
    const [cx, cz] = key.split(",").map(Number);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(c.verts, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(c.uvs, 2));
    geo.setIndex(c.idxs);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.userData.center = new THREE.Vector3(cx * CHUNK + CHUNK / 2, 0, cz * CHUNK + CHUNK / 2);
    group.add(mesh);
  }
  return group;
}
