import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Terrain, distanceToPolygon } from "../terrain/terrain";

/**
 * Built landmark sites: the Swayambhu stupa and the Amideva Buddha Park.
 * They sit at the real map positions. The park uses its real OpenStreetMap
 * outline and the real look of the place: three tall golden statues on
 * decorated pedestals and lotus thrones, a red brick statue terrace, stone
 * stairs, flag poles, pines and a paved plaza.
 */

function lit(color: number, roughness = 0.85, metalness = 0.02): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function add(scene: THREE.Scene, mesh: THREE.Mesh, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/** Flat text sign that always faces the camera, so the place is easy to find. */
export function landmarkLabel(scene: THREE.Scene, text: string, x: number, y: number, z: number, width = 26): void {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "rgba(10,14,20,0.72)";
  ctx.fillRect(0, 20, 512, 84);
  ctx.strokeStyle = "rgba(255,209,102,0.9)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 22, 508, 80);
  ctx.fillStyle = "#ffe9b0";
  ctx.font = "600 54px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(width, width / 4, 1);
  sprite.position.set(x, y, z);
  scene.add(sprite);
}

/** Swayambhunath: whitewashed dome, harmika, gold spire with 13 rings, prayer flags. */
export function buildSwayambhuStupa(x: number, z: number, terrain: Terrain, scene: THREE.Scene): void {
  const ground = terrain.heightAt(x, z);
  const stone = lit(0xcfc7b6, 0.95);
  const white = lit(0xf4f1e8, 0.7);
  const gold = lit(0xd9a531, 0.35, 0.65);
  const maroon = lit(0x7a1f1f, 0.8);

  // stone terrace with steps on the south side
  add(scene, new THREE.Mesh(new THREE.CylinderGeometry(30, 31, 1.6, 40), stone), x, ground + 0.8, z);
  for (let i = 0; i < 5; i++) {
    const w = 12 - i * 1.2;
    add(scene, new THREE.Mesh(new THREE.BoxGeometry(w, 0.32, 1.2), stone), x, ground + 0.16 + i * 0.32, z + 31 + i * 0.9);
  }
  const terraceTop = ground + 1.6;

  // dome: a white hemisphere on a short drum
  add(scene, new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10, 2.2, 32), white), x, terraceTop + 1.1, z);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(9.4, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2), white);
  dome.scale.y = 0.92;
  add(scene, dome, x, terraceTop + 2.2, z);
  // gilt band above the dome
  add(scene, new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.2, 1.2, 24), gold), x, terraceTop + 11.3, z);

  // harmika (square painted block)
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(5, 3.6, 5), maroon), x, terraceTop + 13.7, z);
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 4.4), gold), x, terraceTop + 15.9, z);

  // 13 rings of the spire, then the finial
  for (let i = 0; i < 13; i++) {
    const r = 2.5 - i * 0.15;
    add(scene, new THREE.Mesh(new THREE.TorusGeometry(r, 0.16, 8, 20), gold), x, terraceTop + 16.6 + i * 0.55, z)
      .rotation.x = Math.PI / 2;
  }
  add(scene, new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.2, 20), gold), x, terraceTop + 24.2, z);
  add(scene, new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), gold), x, terraceTop + 26.6, z);

  // prayer flags from the spire to four poles on the terrace edge
  const flagColors = [0x2d6cdf, 0xd94b3a, 0xf0e6d2, 0x2f9e44, 0xf0b429];
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const px = x + Math.cos(ang) * 24, pz = z + Math.sin(ang) * 24;
    const py = terrain.heightAt(px, pz);
    add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 9, 6), maroon), px, py + 4.5, pz);
    const from = new THREE.Vector3(x, terraceTop + 25.4, z);
    const to = new THREE.Vector3(px, py + 8.8, pz);
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const fx = from.x + (to.x - from.x) * t;
      const fy = from.y + (to.y - from.y) * t - 0.6;
      const fz = from.z + (to.z - from.z) * t;
      add(scene, new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), lit(flagColors[i % flagColors.length], 0.9)), fx, fy, fz, false)
        .rotation.y = Math.atan2(to.x - from.x, to.z - from.z) + Math.PI / 2;
    }
  }

  // small gompa beside the stupa
  const gx = x - 42, gz = z + 26;
  const gy = terrain.heightAt(gx, gz);
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(16, 5.5, 10), lit(0xeae4d6, 0.9)), gx, gy + 2.75, gz);
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(17.4, 1.1, 11.4), lit(0x8c2e2e, 0.85)), gx, gy + 6.0, gz);
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 0.3), lit(0x6b4a22, 0.9)), gx, gy + 1.6, gz + 5.1);

  landmarkLabel(scene, "Swayambhunath", x, terraceTop + 34, z, 30);
}

/* ------------------------------------------------------------------ */
/* Amideva Buddha Park (Swayambhu Buddha Park)                         */
/* ------------------------------------------------------------------ */

/**
 * Real outline of Amideva Buddha Park: OpenStreetMap way 1158356596,
 * leisure=park, in world metres (x east, z north).
 */
export const BUDDHA_PARK_FOOTPRINT: [number, number][] = [
  [-120.2, -417.5], [-92.5, -409.2], [-65.1, -381.0], [-26.8, -402.5], [-22.7, -417.6],
  [-39.6, -439.7], [-63.2, -466.0], [-80.9, -458.2], [-97.5, -452.8], [-116.7, -446.6], [-121.6, -427.8],
];
/** Centre of the park footprint (the landmark point in landmarks.json). */
export const BUDDHA_PARK_CENTER: [number, number] = [-70.9, -424.8];
/** Height of the levelled park ground. The terrain is flattened to this value. */
export const BUDDHA_PARK_LEVEL = 1345.5;

/** True when (x, z) is inside the park outline, or within `margin` metres of it. */
export function inParkGrounds(x: number, z: number, margin = 0): boolean {
  return distanceToPolygon(x, z, BUDDHA_PARK_FOOTPRINT) <= margin;
}

type V3 = [number, number, number];

interface ParkMats {
  gold: THREE.MeshStandardMaterial; goldBright: THREE.MeshStandardMaterial; goldDark: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial; robe: THREE.MeshStandardMaterial; hair: THREE.MeshStandardMaterial;
  bowl: THREE.MeshStandardMaterial; lip: THREE.MeshStandardMaterial; pink: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial; blue: THREE.MeshStandardMaterial; teal: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial; cream: THREE.MeshStandardMaterial; white: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial; stone: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial;
  hedge: THREE.MeshStandardMaterial; pine: THREE.MeshStandardMaterial; pineLight: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial; pot: THREE.MeshStandardMaterial; palm: THREE.MeshStandardMaterial;
}

function parkMaterials(): ParkMats {
  const std = (color: number, roughness: number, metalness = 0.02, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    gold: std(0xd6a22a, 0.36, 0.72),
    goldBright: std(0xf1c040, 0.27, 0.8),
    goldDark: std(0x9e7418, 0.45, 0.65),
    skin: std(0xe6b84a, 0.38, 0.62),
    robe: std(0xd2a02b, 0.42, 0.68),
    hair: std(0x1c2a4f, 0.6, 0.2),
    bowl: std(0x18213d, 0.35, 0.4),
    lip: std(0x9a3830, 0.6),
    pink: std(0xe89ab4, 0.6),
    red: std(0x9b2c24, 0.7),
    blue: std(0x1c4f92, 0.6),
    teal: std(0x1d8f8c, 0.55),
    green: std(0x2f7d4a, 0.7),
    cream: std(0xe7e0cf, 0.82),
    white: std(0xf3efe6, 0.7),
    brick: std(0xa64a34, 0.93, 0.02, { side: THREE.DoubleSide }),
    stone: std(0xc6bfb0, 0.9),
    dark: std(0x2c2f36, 0.48, 0.5),
    hedge: std(0x3a6a30, 0.95),
    pine: std(0x2c5633, 0.95),
    pineLight: std(0x3d7244, 0.95),
    trunk: std(0x5b4632, 0.95),
    pot: std(0xa8482e, 0.85),
    palm: std(0x2f6a3a, 0.85),
  };
}

/**
 * Collects simple shapes into buckets per material. finish() merges each bucket
 * into one mesh, so a site with thousands of parts costs only a few draw calls.
 */
class Parts {
  constructor(private base: THREE.Matrix4 = new THREE.Matrix4(), private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()) {}

  /** A sub-frame at pos (local metres), with a uniform scale and a turn around Y. */
  frame(pos: V3, scale = 1, rotY = 0): Parts {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(scale, scale, scale),
    );
    return new Parts(this.base.clone().multiply(m), this.buckets);
  }

  private put(geo: THREE.BufferGeometry, mat: THREE.Material, matrix: THREE.Matrix4): void {
    geo.applyMatrix4(matrix);
    const list = this.buckets.get(mat);
    if (list) list.push(geo);
    else this.buckets.set(mat, [geo]);
  }

  private localMatrix(pos: V3, rot?: V3, scale: V3 = [1, 1, 1]): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0)),
      new THREE.Vector3(scale[0], scale[1], scale[2]),
    );
  }

  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3, rot?: V3, scale?: V3): void {
    this.put(geo, mat, this.base.clone().multiply(this.localMatrix(pos, rot, scale)));
  }
  box(w: number, h: number, d: number, mat: THREE.Material, pos: V3, rot?: V3): void {
    this.mesh(new THREE.BoxGeometry(w, h, d), mat, pos, rot);
  }
  plane(w: number, h: number, mat: THREE.Material, pos: V3, rot?: V3): void {
    this.mesh(new THREE.PlaneGeometry(w, h), mat, pos, rot);
  }
  sphere(r: number, mat: THREE.Material, pos: V3, scale?: V3, rot?: V3, seg = 14): void {
    this.mesh(new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.66))), mat, pos, rot, scale);
  }
  cyl(rt: number, rb: number, h: number, mat: THREE.Material, pos: V3, rot?: V3, seg = 18): void {
    this.mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, pos, rot);
  }
  cone(r: number, h: number, mat: THREE.Material, pos: V3, rot?: V3, seg = 14): void {
    this.mesh(new THREE.ConeGeometry(r, h, seg), mat, pos, rot);
  }
  torus(R: number, t: number, mat: THREE.Material, pos: V3, rot?: V3, seg = 22): void {
    this.mesh(new THREE.TorusGeometry(R, t, 8, seg), mat, pos, rot);
  }
  lathe(profile: [number, number][], mat: THREE.Material, pos: V3, scale?: V3, rot?: V3, seg = 26): void {
    this.mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat, pos, rot, scale);
  }
  /** Round bar from point a to point b. */
  rod(a: V3, b: V3, r: number, mat: THREE.Material, seg = 8): void {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    if (len < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const mid = va.add(vb).multiplyScalar(0.5);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    this.put(new THREE.CylinderGeometry(r, r, len, seg), mat, this.base.clone().multiply(m));
  }
  finish(parent: THREE.Object3D): number {
    let n = 0;
    for (const [mat, geos] of this.buckets) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      n++;
    }
    return n;
  }
}

function pavingTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b9b3a4";
  g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      const t = 190 + Math.floor(Math.random() * 22);
      g.fillStyle = `rgb(${t + 8},${t + 4},${t - 6})`;
      g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
  }
  // fine grain
  for (let i = 0; i < 2500; i++) {
    const v = 140 + Math.floor(Math.random() * 90);
    g.fillStyle = `rgba(${v},${v},${v - 8},0.25)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / 6, 1 / 6); // shape UVs are in metres: one tile = 6 m (4 x 4 slabs)
  tex.anisotropy = 8;
  return tex;
}

/** The Buddhist flag: five vertical colours plus the composite stripe. */
function buddhistFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 192;
  c.height = 480;
  const g = c.getContext("2d")!;
  const cols = ["#2a56c6", "#f0c419", "#d6362c", "#f2efe6", "#ee8a1f"];
  const w = 192 / 6;
  for (let i = 0; i < 5; i++) {
    g.fillStyle = cols[i]!;
    g.fillRect(i * w, 0, w + 1, 480);
    g.fillRect(5 * w, i * 96, w + 1, 97);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function signTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 176;
  const g = c.getContext("2d")!;
  g.fillStyle = "#17264a";
  g.fillRect(0, 0, 1024, 176);
  g.strokeStyle = "#ffd66b";
  g.lineWidth = 8;
  g.strokeRect(8, 8, 1008, 160);
  g.fillStyle = "#ffd66b";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "700 78px system-ui, sans-serif";
  g.fillText("AMIDEVA BUDDHA PARK", 512, 72);
  g.font = "500 34px system-ui, sans-serif";
  g.fillStyle = "#e8e2d2";
  g.fillText("Swayambhu · Kathmandu", 512, 136);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ---------- statue parts (local metres, the statues face -z = south) ---------- */

/** Gold lotus seat with upward petals for the main Buddha. Origin at its base, seat top at y = 2.8. */
function lotusCup(p: Parts, m: ParkMats, r: number): void {
  p.cyl(r * 0.94, r, 1.3, m.gold, [0, 0.65, 0]);
  p.torus(r * 0.99, 0.22, m.goldDark, [0, 1.3, 0], [Math.PI / 2, 0, 0]);
  const row = (rad: number, y: number, w: number, h: number, n: number, off: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + off;
      p.sphere(1, i % 2 ? m.gold : m.goldBright, [Math.cos(a) * rad, y, Math.sin(a) * rad], [w, h, 0.34], [0, Math.PI / 2 - a, 0], 10);
    }
  };
  row(r * 0.94, 1.7, 0.95, 1.4, 26, 0);
  row(r * 0.84, 2.15, 0.85, 1.3, 26, Math.PI / 26);
  p.cyl(r * 0.87, r * 0.9, 0.55, m.goldBright, [0, 2.55, 0]);
}

/** Wide inverted-lotus throne for the two flanking statues. r = widest radius; seat top at y = 3.7. */
function lotusBowl(p: Parts, m: ParkMats, r: number): void {
  p.lathe(
    [[r * 0.5, 0], [r * 0.86, 0.68], [r, 1.55], [r * 0.96, 2.4], [r * 0.8, 3.1], [r * 0.7, 3.7]],
    m.gold, [0, 0, 0],
  );
  const row = (rad: number, y: number, w: number, h: number, n: number, off: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + off;
      p.sphere(1, i % 2 ? m.goldBright : m.gold, [Math.cos(a) * rad, y, Math.sin(a) * rad], [w, h, 0.34], [0.28, Math.PI / 2 - a, 0], 10);
    }
  };
  row(r * 0.93, 1.5, r * 0.165, r * 0.24, 24, 0);
  row(r * 0.83, 2.35, r * 0.15, r * 0.22, 24, Math.PI / 24);
  p.torus(r * 0.7, 0.26, m.goldBright, [0, 3.65, 0], [Math.PI / 2, 0, 0]);
}

/** Eyes, brows, ears, urna, nose and lips. cy = head centre y, zf = front z of the face, s = head radius. */
function faceFeatures(p: Parts, m: ParkMats, cy: number, zf: number, s: number): void {
  for (const side of [-1, 1]) {
    p.sphere(1, m.hair, [side * 0.4 * s, cy + 0.1 * s, zf + 0.06 * s], [0.22 * s, 0.075 * s, 0.06 * s], [0, 0, side * -0.08], 10);
    p.box(0.56 * s, 0.075 * s, 0.06 * s, m.hair, [side * 0.4 * s, cy + 0.33 * s, zf + 0.02 * s], [0, 0, side * -0.16]);
    p.sphere(1, m.skin, [side * 1.0 * s, cy - 0.12 * s, zf + 1.0 * s], [0.14 * s, 0.55 * s, 0.2 * s], undefined, 10);
    p.sphere(1, m.skin, [side * 1.01 * s, cy - 0.88 * s, zf + 1.02 * s], [0.09 * s, 0.25 * s, 0.11 * s], undefined, 8);
  }
  p.sphere(0.075 * s, m.goldBright, [0, cy + 0.5 * s, zf - 0.01 * s], undefined, undefined, 8);
  p.cone(0.15 * s, 0.42 * s, m.skin, [0, cy - 0.12 * s, zf - 0.02 * s], [-Math.PI / 2, 0, 0], 10);
  p.sphere(1, m.lip, [0, cy - 0.5 * s, zf + 0.02 * s], [0.27 * s, 0.085 * s, 0.08 * s], undefined, 10);
  p.sphere(1, m.lip, [0, cy - 0.6 * s, zf + 0.01 * s], [0.2 * s, 0.075 * s, 0.075 * s], undefined, 10);
}

/** Shakyamuni Buddha, 67 ft (20.4 m) tall, seated, holding the dark alms bowl. Origin at the lotus base. */
function seatedShakyamuni(p: Parts, m: ParkMats): void {
  lotusCup(p, m, 7.0);
  // crossed legs
  p.sphere(1, m.robe, [0, 4.0, 0.1], [5.7, 1.55, 3.25], undefined, 22);
  p.sphere(1, m.robe, [-5.05, 3.9, -0.45], [1.5, 1.2, 1.75], undefined, 16);
  p.sphere(1, m.robe, [5.05, 3.9, -0.45], [1.5, 1.2, 1.75], undefined, 16);
  p.sphere(1, m.skin, [0.75, 4.85, -2.55], [1.05, 0.55, 0.85], undefined, 12);
  // torso in the robe
  p.lathe([[3.5, 0], [3.9, 1.5], [4.3, 3.2], [4.55, 4.9], [4.45, 5.9], [3.85, 6.6], [2.3, 7.05], [1.35, 7.3]], m.robe, [0, 5.0, 0], [1, 1, 0.62]);
  p.sphere(1, m.robe, [-4.05, 10.85, 0], [1.7, 1.5, 1.5], undefined, 16);
  p.sphere(1, m.robe, [4.05, 10.85, 0], [1.7, 1.5, 1.5], undefined, 16);
  // robe folds: sash from the left shoulder across the chest and the neckline
  p.rod([3.5, 11.55, -1.95], [-3.05, 6.45, -2.35], 0.42, m.goldDark, 10);
  p.rod([-2.1, 11.35, -1.95], [0.1, 9.0, -2.62], 0.3, m.goldDark, 8);
  p.rod([2.2, 11.4, -1.95], [0.1, 9.0, -2.62], 0.3, m.goldDark, 8);
  // arms: shoulders to elbows, elbows to the hands in the lap
  for (const s of [-1, 1]) {
    p.rod([s * 4.35, 10.2, -0.1], [s * 4.8, 7.0, -0.9], 1.15, m.robe, 12);
    p.rod([s * 4.8, 7.0, -0.9], [s * 1.95, 5.55, -2.65], 0.95, m.robe, 12);
    p.sphere(0.95, m.skin, [s * 1.55, 5.35, -2.95], [1, 0.55, 1.1], undefined, 12);
  }
  // dark blue alms bowl with gold dots, resting on both hands
  p.sphere(1, m.bowl, [0, 5.9, -3.15], [1.6, 0.9, 1.6], undefined, 20);
  p.torus(1.58, 0.12, m.goldDark, [0, 6.34, -3.15], [Math.PI / 2, 0, 0], 24);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    p.sphere(0.14, m.goldBright, [Math.cos(a) * 1.48, 5.78, -3.15 + Math.sin(a) * 1.48], undefined, undefined, 6);
  }
  // neck and head
  p.cyl(1.05, 1.35, 1.5, m.skin, [0, 12.95, 0], undefined, 18);
  p.sphere(1, m.skin, [0, 14.9, -0.1], [2.25, 2.45, 2.2], undefined, 24);
  faceFeatures(p, m, 14.9, -2.3, 2.25);
  // dark blue curled hair: a cap over the top and back of the skull, with rows of curls
  p.sphere(1, m.hair, [0, 15.65, 0.4], [2.36, 2.0, 2.25], undefined, 22);
  for (let ring = 0; ring < 4; ring++) {
    const theta = 0.18 * Math.PI + ring * 0.105 * Math.PI;
    const n = 8 + ring * 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.4;
      const x = Math.sin(theta) * Math.cos(a), y = Math.cos(theta), z = Math.sin(theta) * Math.sin(a);
      if (z < -0.1 && y < 0.5) continue; // keep the face clear
      p.sphere(0.37, m.hair, [2.36 * x, 15.65 + 2.0 * y, 0.4 + 2.25 * z], [1, 0.9, 1], undefined, 8);
    }
  }
  // ushnisha with the gold finial
  p.sphere(1, m.hair, [0, 18.0, 0.15], [1.15, 1.05, 1.15], undefined, 16);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    p.sphere(0.22, m.hair, [Math.cos(a) * 0.62, 18.55, 0.15 + Math.sin(a) * 0.62], undefined, undefined, 6);
  }
  p.sphere(0.34, m.goldBright, [0, 19.2, 0.15], undefined, undefined, 12);
  p.cone(0.2, 0.8, m.goldBright, [0, 19.8, 0.15], undefined, 10);
}

/** Four-armed Avalokiteshvara (Chenrezig): crown, hands in prayer, lotus in the raised hand. ~18 m tall. */
function seatedAvalokiteshvara(p: Parts, m: ParkMats): void {
  lotusBowl(p, m, 5.9);
  // crossed legs
  p.sphere(1, m.robe, [0, 5.45, 0.15], [4.4, 1.25, 2.75], undefined, 20);
  p.sphere(1, m.robe, [-3.75, 5.3, -0.4], [1.25, 1.0, 1.4], undefined, 14);
  p.sphere(1, m.robe, [3.75, 5.3, -0.4], [1.25, 1.0, 1.4], undefined, 14);
  // torso
  p.lathe([[2.55, 0], [2.85, 1.2], [3.15, 2.6], [3.4, 4.0], [3.35, 4.8], [2.85, 5.4], [1.65, 5.75], [1.0, 5.95]], m.robe, [0, 6.35, 0], [1, 1, 0.62]);
  p.sphere(1, m.robe, [-3.05, 10.7, 0], [1.35, 1.2, 1.2], undefined, 14);
  p.sphere(1, m.robe, [3.05, 10.7, 0], [1.35, 1.2, 1.2], undefined, 14);
  // neck, head, face
  p.cyl(0.82, 1.05, 1.4, m.skin, [0, 12.6, 0], undefined, 16);
  p.sphere(1, m.skin, [0, 14.3, -0.05], [1.75, 1.9, 1.7], undefined, 22);
  faceFeatures(p, m, 14.3, -1.75, 1.75);
  // necklaces and pendant
  p.torus(1.9, 0.17, m.goldBright, [0, 12.35, -0.5], [1.35, 0, 0], 20);
  p.torus(2.55, 0.14, m.goldBright, [0, 10.6, -0.9], [1.25, 0, 0], 22);
  p.sphere(0.26, m.teal, [0, 10.15, -2.15], undefined, undefined, 10);
  // hair behind the head and long locks over the shoulders
  p.sphere(1, m.hair, [0, 14.75, 0.3], [1.82, 1.7, 1.75], undefined, 18);
  for (const side of [-1, 1]) {
    p.rod([side * 1.5, 14.3, 0.4], [side * 1.95, 11.2, -0.5], 0.32, m.hair, 8);
    p.sphere(0.34, m.hair, [side * 1.98, 10.9, -0.55], [0.9, 1.3, 0.9], undefined, 8);
  }
  // crown: band and seven jeweled leaves, the centre leaf tallest
  p.cyl(1.88, 1.95, 0.55, m.goldBright, [0, 15.9, -0.02], undefined, 22);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.42;
    const x = Math.sin(a) * 1.86, z = -0.05 - Math.cos(a) * 1.86;
    const h = i === 3 ? 1.85 : i % 2 === 0 ? 1.15 : 1.5;
    p.box(0.72, h, 0.22, m.goldBright, [x, 16.15 + h / 2, z], [0, Math.PI - a, 0]);
    p.sphere(0.17, i % 2 === 0 ? m.teal : m.red, [Math.sin(a) * 2.02, 16.2 + h * 0.55, -0.05 - Math.cos(a) * 2.02], undefined, undefined, 8);
    p.sphere(0.15, m.goldDark, [x, 16.25 + h, z], undefined, undefined, 8);
  }
  // four arms: inner pair in prayer at the chest, outer pair raised to the sides
  for (const side of [-1, 1]) {
    p.rod([side * 2.55, 10.45, -0.5], [side * 2.85, 8.35, -1.85], 0.78, m.skin, 12);
    p.rod([side * 2.85, 8.35, -1.85], [side * 0.62, 8.75, -2.85], 0.66, m.skin, 12);
    p.sphere(1, m.skin, [side * 0.22, 9.3, -2.98], [0.3, 0.95, 0.6], [0, 0, side * -0.12], 12);
    p.rod([side * 3.3, 10.25, 0], [side * 4.65, 7.6, -0.5], 0.78, m.skin, 12);
    p.rod([side * 4.65, 7.6, -0.5], [side * 4.65, 11.0, -1.35], 0.66, m.skin, 12);
    p.sphere(0.62, m.skin, [side * 4.68, 11.35, -1.4], [1, 1.1, 1], undefined, 12);
    p.torus(0.86, 0.1, m.goldBright, [side * 3.3, 9.35, -0.25], [0.1, 0, side * 0.25], 14);
  }
  // lotus flower held in the raised left hand (viewer's right)
  p.rod([4.7, 11.3, -1.45], [5.05, 13.5, -1.95], 0.08, m.green, 6);
  p.sphere(0.5, m.pink, [5.05, 13.9, -2.0], [1, 0.8, 1], undefined, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    p.sphere(1, m.pink, [5.05 + Math.cos(a) * 0.5, 13.9, -2.0 + Math.sin(a) * 0.5], [0.32, 0.2, 0.32], [0, 0, 0.3], 8);
  }
  p.sphere(0.2, m.goldBright, [5.05, 14.05, -2.3], undefined, undefined, 8);
}

/** Padmasambhava (Guru Rinpoche): lotus hat with ear flaps, vajra, skull cup and khatvanga staff. ~17 m tall. */
function seatedPadmasambhava(p: Parts, m: ParkMats): void {
  lotusBowl(p, m, 5.0);
  // crossed legs
  p.sphere(1, m.robe, [0, 4.7, 0.1], [3.7, 1.1, 2.4], undefined, 18);
  p.sphere(1, m.robe, [-3.15, 4.55, -0.35], [1.05, 0.85, 1.2], undefined, 12);
  p.sphere(1, m.robe, [3.15, 4.55, -0.35], [1.05, 0.85, 1.2], undefined, 12);
  // torso
  p.lathe([[2.2, 0], [2.45, 1.1], [2.7, 2.3], [2.92, 3.5], [2.86, 4.2], [2.4, 4.7], [1.4, 5.0], [0.88, 5.15]], m.robe, [0, 5.45, 0], [1, 1, 0.62]);
  p.sphere(1, m.robe, [-2.62, 9.3, 0], [1.15, 1.05, 1.05], undefined, 14);
  p.sphere(1, m.robe, [2.62, 9.3, 0], [1.15, 1.05, 1.05], undefined, 14);
  // neck, head, face
  p.cyl(0.7, 0.9, 1.2, m.skin, [0, 10.95, 0], undefined, 16);
  p.sphere(1, m.skin, [0, 12.35, -0.05], [1.5, 1.65, 1.45], undefined, 22);
  faceFeatures(p, m, 12.35, -1.5, 1.5);
  // hair and the lotus hat with its ear flaps
  p.sphere(1, m.hair, [0, 12.7, 0.25], [1.55, 1.45, 1.5], undefined, 16);
  for (const side of [-1, 1]) p.rod([side * 1.3, 12.3, 0.3], [side * 1.6, 10.2, -0.3], 0.26, m.hair, 8);
  p.cyl(1.66, 1.76, 0.6, m.goldBright, [0, 13.8, 0], undefined, 20);
  p.cone(1.56, 2.0, m.goldBright, [0, 15.05, 0], undefined, 20);
  p.torus(1.66, 0.11, m.red, [0, 14.12, 0], [Math.PI / 2, 0, 0], 22);
  for (const side of [-1, 1]) {
    p.box(0.5, 1.75, 0.95, m.red, [side * 1.62, 13.1, 0], [0, 0, side * 0.16]);
    p.box(0.54, 0.3, 1.0, m.goldBright, [side * 1.75, 12.3, 0], [0, 0, side * 0.16]);
  }
  p.sphere(0.26, m.goldBright, [0, 16.15, 0], undefined, undefined, 10);
  p.cone(0.15, 0.7, m.goldBright, [0, 16.6, 0], undefined, 10);
  // right arm (viewer's left) raised at the chest, holding the vajra
  p.rod([-2.62, 9.15, -0.1], [-3.35, 6.9, -1.0], 0.62, m.skin, 12);
  p.rod([-3.35, 6.9, -1.0], [-2.2, 8.3, -2.35], 0.52, m.skin, 12);
  p.sphere(0.52, m.skin, [-2.18, 8.4, -2.42], [1, 1.05, 1], undefined, 12);
  p.rod([-2.2, 8.2, -2.5], [-2.2, 9.45, -2.5], 0.09, m.goldBright, 8);
  p.sphere(0.22, m.goldBright, [-2.2, 8.82, -2.5], undefined, undefined, 10);
  p.cone(0.2, 0.42, m.goldBright, [-2.2, 9.66, -2.5], undefined, 10);
  p.cone(0.2, 0.42, m.goldBright, [-2.2, 7.98, -2.5], [Math.PI, 0, 0], 10);
  // left arm (viewer's right) resting in the lap, holding the white skull cup
  p.rod([2.62, 9.15, -0.1], [3.15, 6.6, -1.0], 0.62, m.skin, 12);
  p.rod([3.15, 6.6, -1.0], [1.25, 5.5, -2.5], 0.52, m.skin, 12);
  p.sphere(0.48, m.skin, [1.1, 5.55, -2.58], [1, 0.85, 1], undefined, 12);
  p.sphere(1, m.white, [1.05, 5.95, -2.78], [0.72, 0.5, 0.72], undefined, 14);
  p.torus(0.7, 0.07, m.goldBright, [1.05, 6.12, -2.78], [Math.PI / 2, 0, 0], 18);
  // khatvanga (tantric staff) leaning on the left shoulder
  p.rod([2.1, 5.1, -1.6], [2.85, 14.3, -1.2], 0.085, m.goldDark, 8);
  p.sphere(0.24, m.pink, [2.86, 14.45, -1.2], undefined, undefined, 10);
  p.cone(0.11, 0.75, m.goldBright, [2.86, 15.05, -1.2], undefined, 8);
  p.cone(0.1, 0.6, m.goldBright, [2.6, 14.9, -1.2], [0, 0, 0.45], 8);
  p.cone(0.1, 0.6, m.goldBright, [3.12, 14.9, -1.2], [0, 0, -0.45], 8);
  // necklace
  p.torus(1.55, 0.13, m.goldBright, [0, 10.75, -0.4], [1.3, 0, 0], 18);
}

/**
 * Painted, gilded tiered pedestal. Base at y0, top at y0 + 0.7 + height.
 * half = half width of the main block (metres).
 */
function ornatePedestal(p: Parts, m: ParkMats, uc: number, vc: number, y0: number, half: number, height: number): void {
  const w = half * 2;
  p.box(w + 1.0, 0.7, w + 1.0, m.cream, [uc, y0 + 0.35, vc]);
  let y = y0 + 0.7;
  const tiers: { h: number; grow: number; panel: THREE.MeshStandardMaterial | null; inner: THREE.MeshStandardMaterial | null }[] = [
    { h: height * 0.26, grow: 0.12, panel: m.red, inner: m.blue },
    { h: height * 0.34, grow: 0.42, panel: m.blue, inner: m.teal },
    { h: height * 0.24, grow: 0.12, panel: m.red, inner: m.goldDark },
    { h: height * 0.16, grow: 0.85, panel: null, inner: null },
  ];
  for (const t of tiers) {
    const tw = w + t.grow * 2;
    p.box(tw, t.h, tw, t.grow > 0.6 ? m.goldBright : m.gold, [uc, y + t.h / 2, vc]);
    if (t.panel && t.inner) {
      p.box(tw + 0.16, 0.16, tw + 0.16, m.goldBright, [uc, y + t.h - 0.08, vc]);
      const pw = tw * 0.8, ph = t.h * 0.6, py = y + t.h * 0.5;
      for (const sign of [-1, 1]) {
        // painted panels with gold studs on the south and north faces
        p.box(pw, ph, 0.12, t.panel, [uc, py, vc + sign * (tw / 2 + 0.05)]);
        p.box(pw * 0.84, ph * 0.7, 0.16, t.inner, [uc, py, vc + sign * (tw / 2 + 0.07)]);
        for (const k of [-0.3, 0, 0.3]) p.sphere(0.2, m.goldBright, [uc + k * pw, py, vc + sign * (tw / 2 + 0.17)], undefined, undefined, 8);
        // and on the east and west faces
        p.box(0.12, ph, pw, t.panel, [uc + sign * (tw / 2 + 0.05), py, vc]);
        p.box(0.16, ph * 0.7, pw * 0.84, t.inner, [uc + sign * (tw / 2 + 0.07), py, vc]);
        for (const k of [-0.3, 0, 0.3]) p.sphere(0.2, m.goldBright, [uc + sign * (tw / 2 + 0.17), py, vc + k * pw], undefined, undefined, 8);
      }
    }
    y += t.h;
  }
}

/* ---------- park furniture ---------- */

/** Brick walls around a terrace polygon (points in CCW order, local metres). */
function terraceWalls(poly: [number, number][], h: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    pos.push(a[0], 0, a[1], a[0], h, a[1], b[0], h, b[1], a[0], 0, a[1], b[0], h, b[1], b[0], 0, b[1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Stone steps going down from vTop (towards south). Returns the v of the foot. */
function stairs(p: Parts, m: ParkMats, uc: number, vTop: number, width: number, topY: number, steps = 12, tread = 0.55): number {
  const rise = topY / steps;
  for (let i = 0; i < steps; i++) {
    const h = topY - rise * (i + 1);
    if (h <= 0.01) continue;
    p.box(width, h, tread + 0.02, m.stone, [uc, h / 2, vTop - tread * (i + 0.5)]);
  }
  return vTop - tread * steps;
}

/** Two posts with a top and a mid rail between (x1, y1, z1) and (x2, y2, z2). */
function handrail(p: Parts, m: ParkMats, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
  p.rod([x1, y1 + 0.95, z1], [x2, y2 + 0.95, z2], 0.055, m.dark, 8);
  p.rod([x1, y1 + 0.5, z1], [x2, y2 + 0.5, z2], 0.04, m.dark, 8);
  p.cyl(0.06, 0.06, 1.0, m.dark, [x1, y1 + 0.5, z1], undefined, 8);
  p.cyl(0.06, 0.06, 1.0, m.dark, [x2, y2 + 0.5, z2], undefined, 8);
}

/** Metal railing along a level straight edge. */
function railRun(p: Parts, m: ParkMats, x1: number, z1: number, x2: number, z2: number, y: number): void {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.6) return;
  const n = Math.max(1, Math.round(len / 2.4));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    p.box(0.1, 1.05, 0.1, m.dark, [x1 + (x2 - x1) * t, y + 0.52, z1 + (z2 - z1) * t]);
  }
  const ang = -Math.atan2(z2 - z1, x2 - x1);
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  p.box(len, 0.08, 0.08, m.dark, [mx, y + 1.06, mz], [0, ang, 0]);
  p.box(len, 0.06, 0.06, m.dark, [mx, y + 0.62, mz], [0, ang, 0]);
}

/** Tall chir pine with a rounded, layered dark crown. */
function pine(p: Parts, m: ParkMats, x: number, z: number, y: number, h: number, seed: number): void {
  p.cyl(0.26, 0.48, h * 0.68, m.trunk, [x, y + h * 0.34, z], undefined, 8);
  const blobs: [number, number, number, number, number][] = [
    [0.0, 0.7, 0.0, 0.25, 1.0],
    [0.16, 0.8, 0.1, 0.2, 1.1],
    [-0.18, 0.86, -0.08, 0.18, 1.1],
    [0.06, 0.95, -0.05, 0.16, 1.0],
  ];
  blobs.forEach(([ox, fy, oz, r, hh], i) => {
    const a = seed + i * 1.7;
    p.sphere(
      r * h * 0.7, i % 2 ? m.pineLight : m.pine,
      [x + (ox + Math.cos(a) * 0.08) * h, y + fy * h, z + (oz + Math.sin(a) * 0.08) * h],
      [1.15, 0.62 * hh, 1.15], undefined, 10,
    );
  });
}

/** Rounder garden tree. */
function shadeTree(p: Parts, m: ParkMats, x: number, z: number, y: number, h: number): void {
  p.cyl(0.2, 0.34, h * 0.46, m.trunk, [x, y + h * 0.23, z], undefined, 8);
  p.sphere(h * 0.3, m.pineLight, [x, y + h * 0.64, z], [1.15, 0.9, 1.15], undefined, 12);
  p.sphere(h * 0.24, m.hedge, [x + h * 0.14, y + h * 0.76, z - h * 0.1], [1.1, 0.9, 1.1], undefined, 10);
  p.sphere(h * 0.22, m.pine, [x - h * 0.16, y + h * 0.72, z + h * 0.12], [1.1, 0.85, 1.1], undefined, 10);
}

/** Sago palm in a red pot. */
function sagoPalm(p: Parts, m: ParkMats, x: number, z: number, y: number, s = 1): void {
  p.cyl(0.62 * s, 0.46 * s, 0.85 * s, m.pot, [x, y + 0.42 * s, z], undefined, 14);
  p.cyl(0.68 * s, 0.68 * s, 0.1 * s, m.cream, [x, y + 0.87 * s, z], undefined, 14);
  p.cyl(0.2 * s, 0.28 * s, 1.3 * s, m.trunk, [x, y + 1.5 * s, z], undefined, 8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const tilt = i % 2 ? 0.85 : 1.1;
    p.cone(0.3 * s, 2.3 * s, i % 2 ? m.palm : m.green, [x + Math.cos(a) * 0.95 * s, y + 2.55 * s, z + Math.sin(a) * 0.95 * s], [0, -a, tilt], 6);
  }
}

/** Small pavilion with a golden pagoda roof. */
function shrine(p: Parts, m: ParkMats, x: number, z: number, y: number): void {
  p.box(3.6, 0.5, 3.6, m.cream, [x, y + 0.25, z]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl(0.16, 0.18, 2.5, m.goldBright, [x + sx * 1.35, y + 1.75, z + sz * 1.35], undefined, 8);
  p.box(2.6, 0.7, 2.6, m.goldDark, [x, y + 3.1, z]);
  p.cone(3.1, 1.9, m.goldBright, [x, y + 4.4, z], [0, Math.PI / 4, 0], 4);
  p.sphere(0.26, m.goldBright, [x, y + 5.45, z], undefined, undefined, 10);
  p.cone(0.14, 0.7, m.goldBright, [x, y + 5.9, z], undefined, 8);
}

/** Tall pole with the Buddhist flag. */
function flagPole(p: Parts, m: ParkMats, flagMat: THREE.Material, x: number, z: number, y: number, h = 13): void {
  p.cyl(0.08, 0.13, h, m.cream, [x, y + h / 2, z], undefined, 10);
  p.sphere(0.22, m.goldBright, [x, y + h + 0.1, z], undefined, undefined, 10);
  p.cone(0.16, 0.6, m.goldBright, [x, y + h + 0.5, z], undefined, 8);
  p.plane(2.0, 4.8, flagMat, [x, y + h - 2.75, z - 1.05], [0, Math.PI / 2, 0]);
}

/** A sagging string of small prayer flags between two anchor points. */
function prayerFlags(p: Parts, cols: THREE.Material[], a: V3, b: V3, sag: number, n = 16): void {
  const ang = -Math.atan2(b[2] - a[2], b[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[2] + (b[2] - a[2]) * t;
    const y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t);
    p.plane(0.62, 0.8, cols[i % cols.length]!, [x, y - 0.4, z], [0, ang, 0]);
  }
}

/**
 * Amideva Buddha Park at Swayambhu, built on its real OSM outline:
 *  - upper terrace (red brick walls, white coping, railings, three stone stairs)
 *  - gold Shakyamuni Buddha (20.4 m) on an ornate pedestal, with four-armed
 *    Avalokiteshvara on the left and Padmasambhava on the right
 *  - paved plaza, stone stele, golden-roofed shrines, planters, sago palms,
 *    flag poles with prayer flags, pines behind the statues and the entrance sign.
 */
export function buildBuddhaPark(x: number, z: number, terrain: Terrain, scene: THREE.Scene): void {
  const baseY = terrain.heightAt(x, z) + 0.15; // the ground here was levelled to BUDDHA_PARK_LEVEL
  const root = new THREE.Group();
  root.position.set(x, baseY, z);
  scene.add(root);

  const m = parkMaterials();
  const p = new Parts();

  const paveMat = new THREE.MeshStandardMaterial({ map: pavingTexture(), roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const flagMat = new THREE.MeshStandardMaterial({ map: buddhistFlagTexture(), roughness: 0.85, side: THREE.DoubleSide });
  const signMat = new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.7 });
  const flagCols = [0x2a56c6, 0xf0c419, 0xd6362c, 0xf2efe6, 0xee8a1f].map((c) => lit(c, 0.85));

  // local footprint of the park (u east, v north)
  const foot: [number, number][] = BUDDHA_PARK_FOOTPRINT.map(([px, pz]) => [px - BUDDHA_PARK_CENTER[0], pz - BUDDHA_PARK_CENTER[1]]);

  // --- paved plaza on the real park outline, with a stone kerb ---
  const paveGeo = new THREE.ShapeGeometry(new THREE.Shape(foot.map(([u, v]) => new THREE.Vector2(u, -v))));
  paveGeo.rotateX(-Math.PI / 2);
  const pave = new THREE.Mesh(paveGeo, paveMat);
  pave.receiveShadow = true;
  root.add(pave);
  for (let i = 0; i < foot.length; i++) {
    const a = foot[i]!, b = foot[(i + 1) % foot.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    p.box(len + 0.5, 0.5, 0.55, m.cream, [(a[0] + b[0]) / 2, 0.22, (a[1] + b[1]) / 2], [0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0]);
  }

  // --- upper statue terrace: 3.2 m high, red brick walls, paved top ---
  const TERRACE: [number, number][] = [[-36, 5.5], [42, 5.5], [44.2, 19.5], [41.0, 20.6], [8.3, 41.0], [-19.8, 13.4]];
  const TH = 3.2;
  const walls = new THREE.Mesh(terraceWalls(TERRACE, TH), m.brick);
  walls.castShadow = true;
  walls.receiveShadow = true;
  root.add(walls);
  const topGeo = new THREE.ShapeGeometry(new THREE.Shape(TERRACE.map(([u, v]) => new THREE.Vector2(u, -v))));
  topGeo.rotateX(-Math.PI / 2);
  const topMesh = new THREE.Mesh(topGeo, paveMat);
  topMesh.position.y = TH;
  topMesh.receiveShadow = true;
  root.add(topMesh);
  // white stone coping along the terrace edge
  for (let i = 0; i < TERRACE.length; i++) {
    const a = TERRACE[i]!, b = TERRACE[(i + 1) % TERRACE.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    p.box(len + 0.5, 0.42, 0.75, m.white, [(a[0] + b[0]) / 2, TH + 0.16, (a[1] + b[1]) / 2], [0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0]);
  }

  // --- stairs: wide main flight in front of the Buddha, plus east and west flights ---
  const STEPS = 12, TREAD = 0.55;
  const mainU = 10, mainW = 9;
  const bottomMain = stairs(p, m, mainU, 5.3, mainW, TH, STEPS, TREAD);
  const runMain = 5.7 - bottomMain;
  const slope = -Math.atan2(TH, runMain);
  for (const side of [-1, 1]) {
    const ux = mainU + side * (mainW / 2 + 0.25);
    handrail(p, m, ux, TH, 5.4, ux, 0, bottomMain);
    p.box(0.5, 0.4, Math.hypot(TH, runMain) + 0.4, m.stone, [ux + side * 0.2, TH / 2 + 0.05, (5.7 + bottomMain) / 2], [slope, 0, 0]);
  }
  for (const s of [{ uc: -31.25, w: 4.5 }, { uc: 36.5, w: 4.5 }]) {
    const bottom = stairs(p, m, s.uc, 5.4, s.w, TH, STEPS, TREAD);
    handrail(p, m, s.uc + s.w / 2 + 0.15, TH, 5.4, s.uc + s.w / 2 + 0.15, 0, bottom);
  }

  // --- railings along the terrace edge (gaps at the stairs) ---
  const ry = TH + 0.34;
  railRun(p, m, -36, 5.5, -33.5, 5.5, ry);
  railRun(p, m, -29, 5.5, mainU - mainW / 2, 5.5, ry);
  railRun(p, m, mainU + mainW / 2, 5.5, 34.25, 5.5, ry);
  railRun(p, m, 38.75, 5.5, 42, 5.5, ry);
  for (let i = 1; i < TERRACE.length; i++) {
    const a = TERRACE[i]!, b = TERRACE[(i + 1) % TERRACE.length]!;
    railRun(p, m, a[0], a[1], b[0], b[1], ry);
  }

  // --- the three statues on painted, gilded pedestals ---
  const PED_C = 6.4, PED_L = 5.4, PED_R = 4.6;
  const CX = 10, CZ = 17.5;   // Shakyamuni Buddha (centre)
  const LX = -6, LZ = 15;     // Avalokiteshvara (viewer's left)
  const RX = 30, RZ = 15;     // Padmasambhava (viewer's right)
  ornatePedestal(p, m, CX, CZ, TH, 6.6, PED_C);
  ornatePedestal(p, m, LX, LZ, TH, 5.4, PED_L);
  ornatePedestal(p, m, RX, RZ, TH, 4.8, PED_R);
  seatedShakyamuni(p.frame([CX, TH + 0.7 + PED_C, CZ], 1), m);
  seatedAvalokiteshvara(p.frame([LX, TH + 0.7 + PED_L, LZ], 1), m);
  seatedPadmasambhava(p.frame([RX, TH + 0.7 + PED_R, RZ], 1), m);

  // --- stone stele with gold script, east of the main stairs ---
  const stX = 20, stZ = -2;
  p.box(6.4, 0.6, 3.4, m.cream, [stX, 0.3, stZ]);
  p.box(4.8, 4.4, 0.7, m.dark, [stX, 2.8, stZ]);
  for (let i = 0; i < 6; i++) p.box(3.4, 0.16, 0.06, m.goldBright, [stX, 4.2 - i * 0.48, stZ - 0.39]);
  p.box(5.4, 0.5, 1.1, m.goldBright, [stX, 5.25, stZ]);
  p.sphere(0.3, m.goldBright, [stX, 5.7, stZ], undefined, undefined, 10);
  for (const side of [-1, 1]) {
    p.cyl(0.26, 0.3, 3.2, m.white, [stX + side * 3.4, 1.9, stZ - 0.2], undefined, 10);
    p.sphere(0.36, m.white, [stX + side * 3.4, 3.85, stZ - 0.2], undefined, undefined, 10);
    p.sphere(0.3, m.pink, [stX + side * 3.4, 4.3, stZ - 0.2], undefined, undefined, 8);
  }

  // --- two small golden-roofed shrines on the plaza ---
  shrine(p, m, 34, -8, 0);
  shrine(p, m, -42, -9, 0);

  // --- low brick planters with clipped hedges at the foot of the terrace wall ---
  const planter = (u1: number, u2: number) => {
    const len = u2 - u1, uc = (u1 + u2) / 2;
    p.box(len + 0.5, 0.75, 2.2, m.brick, [uc, 0.375, 3.9]);
    p.box(len - 0.1, 0.95, 1.6, m.hedge, [uc, 1.15, 3.9]);
  };
  planter(-28, 2);
  planter(18, 34);

  // --- sago palms in red pots: plaza and terrace ---
  const palms: [number, number, number, number][] = [
    [2.6, 1.6, 0, 1.0], [16.4, 0.8, 0, 1.05], [-29.8, 1.4, 0, 0.95], [39.5, 1.5, 0, 0.95],
    [-9, -16, 0, 1.1], [22, -24, 0, 1.15],
    [0, 8.2, TH, 0.8], [19.5, 8.3, TH, 0.85], [40.5, 9.0, TH, 0.8],
  ];
  for (const [u, v, y, s] of palms) sagoPalm(p, m, u, v, y, s);

  // --- flag poles with the Buddhist flag and strings of prayer flags ---
  flagPole(p, m, flagMat, -33, -17, 0, 13);
  flagPole(p, m, flagMat, 30, -19, 0, 13);
  flagPole(p, m, flagMat, -27, 7.5, TH, 13);
  prayerFlags(p, flagCols, [-33, 12.2, -17], [-36, TH + 5.2, 5.5], 1.6, 16);
  prayerFlags(p, flagCols, [30, 12.2, -19], [42, TH + 5.2, 5.5], 1.6, 18);
  prayerFlags(p, flagCols, [-33, 12.4, -17], [30, 12.4, -19], 3.2, 26);
  prayerFlags(p, flagCols, [-27, TH + 12.3, 7.5], [-6, TH + 5.4, 5.5], 1.0, 9);

  // --- entrance sign at the south tip, where the park path comes in ---
  const entU = 3.5, entV = -36.5;
  for (const side of [-1, 1]) {
    p.box(1.1, 3.3, 1.1, m.cream, [entU + side * 5.2, 1.65, entV]);
    p.box(1.5, 0.35, 1.5, m.goldBright, [entU + side * 5.2, 3.45, entV]);
    p.sphere(0.4, m.goldBright, [entU + side * 5.2, 3.9, entV], undefined, undefined, 10);
  }
  p.box(9.8, 1.6, 0.35, m.blue, [entU, 2.75, entV]);
  p.mesh(new THREE.PlaneGeometry(8.9, 1.3), signMat, [entU, 2.75, entV - 0.19], [0, Math.PI, 0]);

  // --- tall chir pines behind and beside the statues, rounder trees on the lawns ---
  const pines: [number, number, number, number][] = [
    [2, 31, TH, 21], [9, 36.5, TH, 23], [16, 33, TH, 20], [23, 27.5, TH, 22], [30, 24.5, TH, 19],
    [36, 21.5, TH, 18], [-4, 24.5, TH, 20],
    [-45, -2, 0, 19], [-43, -11, 0, 21], [-40, -18, 0, 18],
    [14, -31, 0, 20], [25, -17, 0, 21], [-21, -26, 0, 19],
  ];
  pines.forEach(([u, v, y, h], i) => pine(p, m, u, v, y, h, i * 0.9));
  const garden: [number, number, number][] = [
    [-36, -20, 9], [-14, -25, 10], [-4, -33, 9], [18, -27, 11], [34, -13, 9], [-44, -11, 8], [20, -22, 8],
  ];
  for (const [u, v, h] of garden) shadeTree(p, m, u, v, 0, h);

  p.finish(root);
  landmarkLabel(scene, "Swayambhu Buddha Park", x, baseY + 37, z, 34);
}
