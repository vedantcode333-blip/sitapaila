import * as THREE from "three";
import { Terrain } from "../terrain/terrain";

/**
 * Built landmark sites: the Swayambhu stupa and the Swayambhu Buddha Park.
 * They are made of simple shapes so they are always visible and sit exactly on
 * the landmark point from the map data.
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

/** Swayambhu Buddha Park: paved plaza and a tall seated Buddha with two smaller statues. */
export function buildBuddhaPark(x: number, z: number, terrain: Terrain, scene: THREE.Scene): void {
  const ground = terrain.heightAt(x, z);
  const pave = lit(0xb9b2a2, 0.95);
  const sandstone = lit(0xdac9a6, 0.78);
  const robe = lit(0xe6dcc4, 0.8);
  const hair = lit(0x2b3a55, 0.55, 0.1);
  const gold = lit(0xc9a227, 0.4, 0.5);
  const water = new THREE.MeshStandardMaterial({ color: 0x2a7fa8, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.85 });

  // plaza with a low wall and steps towards the road (south)
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(78, 1.0, 62), pave), x, ground + 0.5, z);
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(80, 1.7, 1.2), lit(0x9c957f, 0.95)), x, ground + 0.85, z - 31);
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.7, 64), lit(0x9c957f, 0.95)), x - 39, ground + 0.85, z);
  add(scene, new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.7, 64), lit(0x9c957f, 0.95)), x + 39, ground + 0.85, z);
  for (let i = 0; i < 4; i++) {
    add(scene, new THREE.Mesh(new THREE.BoxGeometry(10 - i, 0.25, 1.1), pave), x, ground + 0.12 + i * 0.25, z - 31 - 1.2 - i * 0.9);
  }
  const plazaTop = ground + 1.0;

  const seatedBuddha = (bx: number, bz: number, height: number) => {
    const s = height / 20;
    const base = new THREE.Group();
    base.position.set(bx, plazaTop, bz);
    scene.add(base);
    const put = (geo: THREE.BufferGeometry, material: THREE.Material, p: [number, number, number], rot?: [number, number, number]) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(p[0] * s, p[1] * s, p[2] * s);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      m.scale.setScalar(s);
      m.castShadow = true;
      m.receiveShadow = true;
      base.add(m);
    };
    // lotus seat with petals
    put(new THREE.CylinderGeometry(6.4, 7.4, 1.4, 28), pave, [0, 0.7, 0]);
    put(new THREE.CylinderGeometry(6.2, 6.5, 0.5, 28), gold, [0, 1.6, 0]);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      put(new THREE.SphereGeometry(1.0, 8, 6), robe, [Math.cos(a) * 6.2, 1.5, Math.sin(a) * 6.2]);
    }
    // crossed legs and knees
    put(new THREE.BoxGeometry(10.6, 2.6, 6.0), robe, [0, 3.4, 0]);
    put(new THREE.SphereGeometry(2.5, 14, 10), robe, [-4.6, 3.9, 0.6]);
    put(new THREE.SphereGeometry(2.5, 14, 10), robe, [4.6, 3.9, 0.6]);
    // waist and chest
    put(new THREE.CylinderGeometry(3.0, 4.2, 5.4, 22), robe, [0, 7.2, 0]);
    put(new THREE.CylinderGeometry(4.3, 3.2, 3.4, 22), robe, [0, 11.2, 0]);
    // arms: shoulders down to the lap
    put(new THREE.CylinderGeometry(0.95, 1.15, 7.4, 12), robe, [-4.0, 8.4, 0.9], [0.2, 0, 0.16]);
    put(new THREE.CylinderGeometry(0.95, 1.15, 7.4, 12), robe, [4.0, 8.4, 0.9], [0.2, 0, -0.16]);
    put(new THREE.SphereGeometry(1.15, 12, 8), sandstone, [-3.0, 4.7, -2.2]);
    put(new THREE.SphereGeometry(1.15, 12, 8), sandstone, [3.0, 4.7, -2.2]);
    // neck, head, hair, ushnisha (the face looks towards -z, south)
    put(new THREE.CylinderGeometry(1.05, 1.25, 1.3, 14), sandstone, [0, 13.6, -0.1]);
    put(new THREE.SphereGeometry(2.45, 24, 18), sandstone, [0, 15.5, -0.2]);
    put(new THREE.SphereGeometry(2.5, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, [0, 15.6, -0.1]);
    put(new THREE.SphereGeometry(1.0, 14, 10), gold, [0, 18.3, -0.1]);
    // halo behind the head
    put(new THREE.CylinderGeometry(4.3, 4.3, 0.22, 30), gold, [0, 15.4, 1.9], [Math.PI / 2, 0, 0]);
  };

  // main 20 m Shakyamuni Buddha, facing south to the road
  seatedBuddha(x, z + 12, 20);
  // the two flanking statues
  seatedBuddha(x - 24, z + 2, 19.5);
  seatedBuddha(x + 24, z + 2, 19.5);

  // pond in front of the statues
  const pond = new THREE.Mesh(new THREE.CircleGeometry(12, 32), water);
  add(scene, pond, x, ground + 0.45, z - 20);
  pond.rotation.x = -Math.PI / 2;
  add(scene, new THREE.Mesh(new THREE.TorusGeometry(12.4, 0.7, 8, 40), pave), x, ground + 0.5, z - 20)
    .rotation.x = -Math.PI / 2;

  // trees around the plaza
  const green = lit(0x3f6b32, 0.95);
  const trunk = lit(0x5a4632, 0.95);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    // no trees in front of the statues
    if (Math.sin(ang) < -0.25) continue;
    const tx = x + Math.cos(ang) * 33, tz = z + Math.sin(ang) * 26;
    const ty = plazaTop;
    add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 4, 6), trunk), tx, ty + 2, tz);
    add(scene, new THREE.Mesh(new THREE.ConeGeometry(3.0, 6.5, 8), green), tx, ty + 6.5, tz);
  }

  landmarkLabel(scene, "Swayambhu Buddha Park", x, plazaTop + 24, z + 12, 30);
}
