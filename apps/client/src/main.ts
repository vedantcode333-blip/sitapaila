import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Terrain } from "./terrain/terrain";
import { buildRoads } from "./roads/roads";
import { buildBuildings } from "./buildings/buildings";
import { buildLandmarks } from "./landmarks/landmarks";
import { createPhysics, PhysicsWorld } from "./physics/physics";
import { Minimap } from "./ui/minimap";
import { buildVegetation } from "./vegetation/vegetation";
import { MultiplayerClient } from "./multiplayer/client";

const app = document.getElementById("app")!;
const hud = document.getElementById("hud")!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87aecd);
scene.fog = new THREE.Fog(0x87aecd, 200, 2500);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 5000);
camera.position.set(0, 120, 200);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);

const sun = new THREE.DirectionalLight(0xfff4e0, 1.2);
sun.position.set(200, 400, 100);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 3000;
sun.shadow.camera.left = -1500;
sun.shadow.camera.right = 1500;
sun.shadow.camera.top = 1500;
sun.shadow.camera.bottom = -1500;
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, 0.35));
scene.add(new THREE.HemisphereLight(0x87ceeb, 0x3a5f2a, 0.4));

let terrain: Terrain | null = null;
let physics: PhysicsWorld | null = null;
let minimap: Minimap | null = null;
let mp: MultiplayerClient | null = null;

async function load() {
  hud.textContent = "Loading data...";
  const [demMeta, roadsRes, bldRes, lmRes, hmBuf] = await Promise.all([
    fetch("data/dem.json").then((r) => r.json()),
    fetch("data/roads.json").then((r) => r.json()),
    fetch("data/buildings.json").then((r) => r.json()),
    fetch("data/landmarks.json").then((r) => r.json()),
    fetch("data/heightmap.bin").then((r) => r.arrayBuffer()),
  ]);
  const heights = new Float32Array(hmBuf);
  terrain = new Terrain(demMeta, heights);
  scene.add(terrain.mesh);
  physics = await createPhysics(terrain);
  mp = new MultiplayerClient(scene);
  // place car at physics body start
  car.position.copy(physics.carBody.translation() as any);

  const roadsMesh = buildRoads(roadsRes.roads, terrain);
  scene.add(roadsMesh);
  minimap = new Minimap(roadsRes.roads, { minX: demMeta.minX, maxX: demMeta.maxX, minZ: demMeta.minZ, maxZ: demMeta.maxZ });

  const buildingsMesh = buildBuildings(bldRes.buildings, terrain);
  scene.add(buildingsMesh);

  const vegRes = await fetch("data/vegetation.json").then((r) => r.json());
  buildVegetation(vegRes.vegetation, terrain, scene);

  buildLandmarks(lmRes.landmarks, terrain, scene);

  hud.textContent = "Sitapaila loaded. Roads:" + roadsRes.roads.length + " Buildings:" + bldRes.buildings.length + " | WASD drive, R reset";
}

load().catch((e) => { console.error(e); hud.textContent = "Load error: " + e; });

// car
const car = new THREE.Mesh(new THREE.BoxGeometry(4, 1.5, 2), new THREE.MeshStandardMaterial({ color: 0xcc3333 }));
scene.add(car);
let carSpeed = 0;
let carYaw = 0;
const keys: Record<string, boolean> = {};
window.addEventListener("keydown", (e) => { keys[e.key.toLowerCase()] = true; if (e.key.toLowerCase() === "r") { carSpeed = 0; carYaw = 0; if (physics) { physics.carBody.setTranslation({ x: 0, y: 5, z: 0 }, true); physics.carBody.setLinvel({ x: 0, y: 0, z: 0 }, true); } } });
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (physics) {
    const body = physics.carBody;
    const maxSpeed = 40;
    if (keys["w"]) carSpeed = Math.min(maxSpeed, carSpeed + 20 * dt);
    else if (keys["s"]) carSpeed = Math.max(-maxSpeed / 2, carSpeed - 30 * dt);
    else carSpeed *= 0.95;
    const steer = (keys["a"] ? 1 : 0) - (keys["d"] ? 1 : 0);
    carYaw += steer * 2.5 * dt * (Math.abs(carSpeed) / maxSpeed + 0.3);
    // set orientation
    body.setRotation({ x: 0, y: Math.sin(carYaw / 2), z: 0, w: Math.cos(carYaw / 2) }, true);
    // set velocity in forward direction (-Z local)
    const fx = -Math.sin(carYaw);
    const fz = -Math.cos(carYaw);
    body.setLinvel({ x: fx * carSpeed, y: body.linvel().y, z: fz * carSpeed }, true);
    physics.step(dt);
    const t = body.translation();
    const r = body.rotation();
    car.position.set(t.x, t.y, t.z);
    car.quaternion.set(r.x, r.y, r.z, r.w);
    if (minimap) minimap.update(car.position.x, car.position.z, carYaw);
    if (mp) mp.update(dt, car.position, carYaw);
    hud.textContent = "Speed: " + Math.abs(carSpeed).toFixed(1) + " m/s (Rapier)";
    camera.position.lerp(new THREE.Vector3(car.position.x + 18, car.position.y + 10, car.position.z + 18), 0.08);
    controls.target.lerp(car.position, 0.2);
    controls.update();
  }
  renderer.render(scene, camera);
}
animate();
