import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Terrain } from "./terrain/terrain";
import { buildRoads } from "./roads/roads";
import { buildRoadMarkings } from "./roads/markings";
import { buildBuildings } from "./buildings/buildings";
import { buildLandmarks } from "./landmarks/landmarks";
import { createPhysics, PhysicsWorld } from "./physics/physics";
import { Minimap } from "./ui/minimap";
import { buildVegetation } from "./vegetation/vegetation";
import { buildStreetlights } from "./props/props";
import { AudioEngine } from "./audio/audio";
import { TrafficManager } from "./traffic/traffic";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { t, setLang, lang } from "./i18n/i18n";
import { VRButton } from "three/examples/jsm/webxr/VRButton.js";
import { PedestrianManager } from "./pedestrians/pedestrians";
import { buildWater } from "./water/water";
import { Navigator } from "./navigation/navigation";
import { MultiplayerClient } from "./multiplayer/client";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { prepareVehicle, seatRider } from "./vehicles/vehicleUtils";

const app = document.getElementById("app")!;
const hud = document.getElementById("hud")!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const isMobile = /Mobi|Android|iPhone|iPad/i.test(window.navigator.userAgent) || (window.innerWidth < 768 && "ontouchstart" in window);
renderer.shadowMap.enabled = !isMobile;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.xr.enabled = true;
app.appendChild(renderer.domElement);
renderer.domElement.setAttribute("role", "img");
renderer.domElement.setAttribute("aria-label", "Sitapaila 3D open world game view");
hud.setAttribute("role", "status");
hud.setAttribute("aria-live", "polite");
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87aecd);
scene.fog = new THREE.Fog(0x87aecd, 250, 2800);
// image-based lighting for realistic metal, glass and paint reflections
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 5000);
camera.position.set(0, 120, 200);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);

const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(200, 400, 100);
sun.castShadow = !isMobile;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 3000;
sun.shadow.camera.left = -1500;
sun.shadow.camera.right = 1500;
sun.shadow.camera.top = 1500;
sun.shadow.camera.bottom = -1500;
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, 0.25));
scene.add(new THREE.HemisphereLight(0xb9d9f2, 0x4a5a35, 0.65));

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.15, 0.4, 0.9);
composer.addPass(bloomPass);
composer.addPass(new SMAAPass(window.innerWidth, window.innerHeight));
composer.addPass(new OutputPass());

let terrain: Terrain | null = null;
let physics: PhysicsWorld | null = null;
let minimap: Minimap | null = null;
let mp: MultiplayerClient | null = null;
let buildingsGroup: THREE.Group | null = null;
let roadsGroup: THREE.Group | null = null;
const audio = new AudioEngine();
let traffic: TrafficManager | null = null;
let pedestrians: PedestrianManager | null = null;
let roadsData: any = null;
let eventTimer = 60;
let streetLamps: THREE.InstancedMesh | null = null;
let navigator: Navigator | null = null;
let navLine: THREE.Line | null = null;
let navDestIndex = 0;
let landmarkList: any[] = [];
let navRoute: { x: number; z: number }[] = [];
let navPrompt = "";
let missionActive = false;
let missionIndex = 0;
let missionTimer = 60;
let missionScore = 0;
let fuel = 100;
let maxSpeedBase = 40;
let damage = 0;
let firstPerson = false;
let photoMode = false;
let editMode = false;
let editPoints: THREE.Vector3[] = [];
let editLine: THREE.Line | null = null;
function rebuildEditLine() {
  if (editLine) { scene.remove(editLine); editLine.geometry.dispose(); editLine = null; }
  if (editPoints.length < 2) return;
  const geo = new THREE.BufferGeometry().setFromPoints(editPoints);
  editLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffff00 }));
  scene.add(editLine);
}
renderer.domElement.addEventListener("click", (ev) => {
  if (!editMode) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(mouse, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pt = new THREE.Vector3();
  if (ray.ray.intersectPlane(plane, pt)) {
    const y = terrain ? terrain.heightAt(pt.x, pt.z) : 0;
    editPoints.push(new THREE.Vector3(pt.x, y + 0.5, pt.z));
    rebuildEditLine();
  }
});
let roomBrowserOpen = false;
let leaderboardOpen = false;
let replayRecording = false;
let replayData: { x: number; y: number; z: number; yaw: number }[] = [];
let replayPlaying = false;
let replayIndex = 0;
const ghost = new THREE.Mesh(new THREE.BoxGeometry(4, 1.5, 2), new THREE.MeshStandardMaterial({ color: 0x00ff00, transparent: true, opacity: 0.6 }));
ghost.visible = false;
scene.add(ghost);

function applyState(s: any) {
  if (physics) {
    const body = useMotorcycle ? physics.motorcycleBody : physics.carBody;
    body.setTranslation({ x: s.x, y: s.y, z: s.z }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }
  car.position.set(s.x, s.y, s.z);
  carYaw = s.yaw ?? 0;
  carSpeed = 0;
  damage = s.damage ?? 0;
  maxSpeedBase = s.maxSpeedBase ?? maxSpeedBase;
  dayTime = s.dayTime ?? dayTime;
  useMotorcycle = !!s.useMotorcycle;
  inCar = s.inCar ?? true;
  car.visible = !useMotorcycle;
  if (typeof motorcycle !== "undefined") motorcycle.visible = useMotorcycle && inCar;
  if (typeof player !== "undefined") player.visible = !inCar;
}
function saveState() {
  const state = {
    x: car.position.x, y: car.position.y, z: car.position.z,
    yaw: carYaw, damage, dayTime, useMotorcycle, inCar, maxSpeedBase,
  };
  try { localStorage.setItem("sitapaila_state", JSON.stringify(state)); } catch {}
  if (mp) mp.saveState(state);
}
function loadState() {
  try {
    const raw = localStorage.getItem("sitapaila_state");
    if (!raw) return;
    const s = JSON.parse(raw);
    applyState(s);
  } catch {}
}
const clouds: THREE.Mesh[] = [];
const trafficLights: THREE.Mesh[] = [];
const cloudGeo = new THREE.PlaneGeometry(80, 40);
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
for (let i = 0; i < 12; i++) {
  const c = new THREE.Mesh(cloudGeo, cloudMat);
  c.position.set((Math.random() - 0.5) * 2000, 120 + Math.random() * 60, (Math.random() - 0.5) * 2000);
  c.rotation.x = Math.PI / 2;
  scene.add(c);
  clouds.push(c);
}

async function load() {
  hud.textContent = t("loading");
  let loaded;
  try {
    loaded = await Promise.all([
      fetch("data/dem.json").then((r) => { if (!r.ok) throw new Error("dem"); return r.json(); }),
      fetch("data/roads.json").then((r) => { if (!r.ok) throw new Error("roads"); return r.json(); }),
      fetch("data/buildings.json").then((r) => { if (!r.ok) throw new Error("buildings"); return r.json(); }),
      fetch("data/landmarks.json").then((r) => { if (!r.ok) throw new Error("landmarks"); return r.json(); }),
      fetch("data/heightmap.bin").then((r) => { if (!r.ok) throw new Error("heightmap"); return r.arrayBuffer(); }),
    ]);
  } catch (e) {
    hud.textContent = "Failed to load data. Run npm run process:data.";
    console.error(e);
    return;
  }
  const [demMeta, roadsRes, bldRes, lmRes, hmBuf] = loaded;
  const heights = new Float32Array(hmBuf);
  terrain = new Terrain(demMeta, heights);
  scene.add(terrain.mesh);
  physics = await createPhysics(terrain);
  mp = new MultiplayerClient(scene, (p) => {
    if (physics) {
      const body = useMotorcycle ? physics.motorcycleBody : physics.carBody;
      body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    car.position.set(p.x, p.y, p.z);
    carYaw = p.yaw;
    carSpeed = 0;
  });
  // place car at physics body start
  car.position.copy(physics.carBody.translation() as any);
  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  try {
    const carGltf: any = await new Promise((res, rej) => gltfLoader.load("/assets/vehicles/car.glb", res, undefined, rej));
    const carModel = carGltf.scene;
    carModel.scale.setScalar(1);
    const cbox = new THREE.Box3().setFromObject(carModel);
    const ccenter = cbox.getCenter(new THREE.Vector3());
    carModel.position.sub(ccenter);
    prepareVehicle(carModel, "car");
    car.add(carModel);
    } catch (e) { console.error("car model load failed", e); }

  try {
    const bikeGltf: any = await new Promise((res, rej) => gltfLoader.load("/assets/vehicles/bike.glb", res, undefined, rej));
    const bikeModel = bikeGltf.scene;
    bikeModel.scale.setScalar(1);
    const bbox = new THREE.Box3().setFromObject(bikeModel);
    const bcenter = bbox.getCenter(new THREE.Vector3());
    bikeModel.position.sub(bcenter);
    prepareVehicle(bikeModel, "bike");
    motorcycle.add(bikeModel);
    // add a CC0 human rider
    try {
      const humanGltf: any = await new Promise((res, rej) => gltfLoader.load("/assets/vehicles/human.glb", res, undefined, rej));
      const humanModel = humanGltf.scene;
      seatRider(humanModel);
      motorcycle.add(humanModel);
    } catch (e) { console.error("human model load failed", e); }
  } catch (e) { console.error("bike model load failed", e); }
  loadState();
  if (mp) mp.loadState((s: any) => { if (s) applyState(s); });
  physics.onCollision((h1, h2) => {
    const handles = [physics!.carBody.collider(0).handle, physics!.motorcycleBody.collider(0).handle];
    if (handles.includes(h1) || handles.includes(h2)) {
      if (Math.abs(carSpeed) > 8) { damage = Math.min(100, damage + Math.abs(carSpeed) * 0.3); audio.playCollision(); }
    }
  });

  roadsData = roadsRes;
  const rg = buildRoads(roadsRes.roads, terrain);
  roadsGroup = rg;
  scene.add(rg);
  scene.add(buildRoadMarkings(roadsRes.roads, terrain));
  const sl = buildStreetlights(roadsRes.roads, terrain, scene);
  streetLamps = sl.lamps;
  for (let i = 0; i < 10; i++) {
    const r = roadsRes.roads[Math.floor(Math.random() * roadsRes.roads.length)];
    const pt = r.coords[Math.floor(Math.random() * r.coords.length)];
    const x = pt[0], z = pt[1];
    const y = terrain.heightAt(x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0x330000 }));
    pole.position.set(x, y + 3, z);
    light.position.set(x, y + 6.5, z);
    scene.add(pole); scene.add(light);
    trafficLights.push(light);
  }
  navigator = new Navigator();
  navigator.build(roadsRes.roads);
  traffic = new TrafficManager(scene, terrain, roadsRes.roads, navigator);
  pedestrians = new PedestrianManager(scene, terrain, roadsRes.roads);
  minimap = new Minimap(roadsRes.roads, { minX: demMeta.minX, maxX: demMeta.maxX, minZ: demMeta.minZ, maxZ: demMeta.maxZ }, lmRes.landmarks.map((l: any) => ({ name: l.name, x: l.x, z: l.z })));
  buildLandmarks(lmRes.landmarks, terrain, scene);

  const bg = buildBuildings(bldRes.buildings, terrain);
  buildingsGroup = bg;
  scene.add(bg);

  landmarkList = lmRes.landmarks;
  const vegRes = await fetch("data/vegetation.json").then((r) => r.json());
  fetch("data/water.json").then((r) => r.json()).then((wRes) => buildWater(wRes.water, terrain as any, scene)).catch(() => {});
  buildVegetation(vegRes.vegetation, terrain, scene);

  fetch("mods/mod.json").then((r) => r.json()).then((mod) => {
    if (mod.carColor) car.traverse((o: any) => { if (o.isMesh && o.material) o.material.color?.set(mod.carColor); });
    if (mod.maxSpeedBase) maxSpeedBase = mod.maxSpeedBase;
  }).catch(() => {});
  hud.textContent = "Sitapaila loaded. Roads:" + roadsRes.roads.length + " Buildings:" + bldRes.buildings.length + " | WASD drive, R reset";
}

window.addEventListener("beforeunload", saveState);
load().catch((e) => { console.error(e); hud.textContent = "Load error: " + e; });

// car
const car = new THREE.Group();
scene.add(car);
const headlights: THREE.SpotLight[] = [];
for (const side of [-1, 1]) {
  const hl = new THREE.SpotLight(0xffffff, 0, 80, Math.PI / 8, 0.4, 1);
  hl.position.set(side * 1.2, 0.8, -1);
  const target = new THREE.Object3D();
  target.position.set(side * 1.2, 0.8, -20);
  car.add(hl);
  car.add(target);
  hl.target = target;
  hl.castShadow = true;
  headlights.push(hl);
}
let carSpeed = 0;
let carYaw = 0;
let inCar = true;
const player = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.2, 8, 16), new THREE.MeshStandardMaterial({ color: 0x2244aa }));
player.visible = false;
scene.add(player);
const motorcycle = new THREE.Group();
motorcycle.visible = false;
scene.add(motorcycle);
let useMotorcycle = false;
const keys: Record<string, boolean> = {};
window.addEventListener("keydown", (e) => { keys[e.key.toLowerCase()] = true;   if (e.key.toLowerCase() === "r") { carSpeed = 0; carYaw = 0; if (physics) { const body = useMotorcycle ? physics.motorcycleBody : physics.carBody; body.setTranslation({ x: 0, y: 5, z: 0 }, true); body.setLinvel({ x: 0, y: 0, z: 0 }, true); } }
  if (e.key.toLowerCase() === "p") { rainEnabled = !rainEnabled; rain.visible = rainEnabled; }
  if (e.key.toLowerCase() === "h") { damage = 0; }
  if (e.key.toLowerCase() === "l") { setLang(lang() === "en" ? "ne" : "en"); }
  if (e.key === "=" || e.key === "+") { maxSpeedBase = Math.min(80, maxSpeedBase + 5); }
  if (e.key === "-" || e.key === "_") { maxSpeedBase = Math.max(20, maxSpeedBase - 5); }
  if (e.key.toLowerCase() === "v") { firstPerson = !firstPerson; }
  if (e.key.toLowerCase() === "j") {
    replayRecording = !replayRecording;
    if (replayRecording) { replayData = []; replayPlaying = false; ghost.visible = false; }
  }
  if (e.key.toLowerCase() === "l") {
    if (replayData.length > 0) { replayPlaying = !replayPlaying; replayIndex = 0; ghost.visible = replayPlaying; }
  }
  if (e.key.toLowerCase() === "b") {
    roomBrowserOpen = !roomBrowserOpen;
    if (roomBrowserOpen && mp) mp.requestRooms();
  }
  if (e.key.toLowerCase() === "1") { if (mp) mp.joinRoom("world"); }
  if (e.key.toLowerCase() === "2") { if (mp) mp.joinRoom("race"); }
  if (e.key.toLowerCase() === "t") {
    leaderboardOpen = !leaderboardOpen;
    if (leaderboardOpen && mp) mp.requestLeaderboard();
  }
  if (e.key.toLowerCase() === "e") { editMode = !editMode; }
  if (e.key === "Enter") { editMode = false; }
  if (e.key === "Backspace" && editMode && editPoints.length) { editPoints.pop(); rebuildEditLine(); }
  if (e.key.toLowerCase() === "c") {
    if (minimap) { minimap.colorblind = !minimap.colorblind; }
  }
  if (e.key.toLowerCase() === "k") {
    photoMode = !photoMode;
    const hudEl = document.getElementById("hud");
    if (hudEl) hudEl.style.display = photoMode ? "none" : "block";
    if (minimap) (minimap as any).canvas.style.display = photoMode ? "none" : "block";
  }
  if (e.key.toLowerCase() === "o") {
    missionActive = true;
    missionIndex = 0;
    missionTimer = 60;
    missionScore = 0;
  }
  if (e.key.toLowerCase() === "n") {
    if (landmarkList.length && navigator) {
      const lm = landmarkList[navDestIndex % landmarkList.length];
      navDestIndex++;
      const path = navigator.route(car.position.x, car.position.z, lm.x, lm.z);
      if (navLine) { scene.remove(navLine); navLine.geometry.dispose(); navLine = null; }
      navRoute = path;
      if (minimap) minimap.setRoute(path);
      if (path.length) {
        const pts = path.map((p: any) => new THREE.Vector3(p.x, (terrain ? terrain.heightAt(p.x, p.z) : 0) + 0.5, p.z));
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        navLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x00ff00 }));
        scene.add(navLine);
      }
    }
  }
  if (e.key.toLowerCase() === "m") {
    useMotorcycle = !useMotorcycle;
    car.visible = !useMotorcycle;
    motorcycle.visible = useMotorcycle && inCar;
  }
  if (e.key.toLowerCase() === "f") {
    if (inCar) {
      inCar = false;
      motorcycle.visible = false;
      car.visible = !useMotorcycle;
      player.position.copy(car.position);
      player.position.y = car.position.y + 1;
      player.visible = true;
      carSpeed = 0;
    } else if (player.position.distanceTo(car.position) < 6) {
      inCar = true;
      player.visible = false;
      car.visible = !useMotorcycle;
      motorcycle.visible = useMotorcycle;
    }
  } });
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let dayTime = 0.25; // 0..1
let started = false;
let rainEnabled = false;
const rainCount = 2000;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) { rainPos[i*3] = (Math.random()-0.5)*200; rainPos[i*3+1] = Math.random()*100; rainPos[i*3+2] = (Math.random()-0.5)*200; }
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.PointsMaterial({ color: 0xaaccff, size: 0.4 });
const rain = new THREE.Points(rainGeo, rainMat);
rain.visible = false;
scene.add(rain);
function animate() {
    // requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!started) { composer.render(); return; }
  dayTime = (dayTime + dt / 120) % 1;
  const sunAngle = dayTime * Math.PI * 2;
  sun.position.set(Math.cos(sunAngle) * 500, Math.sin(sunAngle) * 400 + 100, Math.sin(sunAngle) * 200);
  sun.intensity = 0.15 + 0.9 * Math.max(0, Math.sin(sunAngle));
  const sky = new THREE.Color().lerpColors(new THREE.Color(0x05051a), new THREE.Color(0x87aecd), Math.max(0, Math.sin(sunAngle)));
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 200, 2500);
  const night = sun.intensity < 0.3;
  for (const hl of headlights) hl.intensity = night ? 2 : 0;
  if (streetLamps) {
    const mat = streetLamps.material as THREE.MeshStandardMaterial;
    mat.emissive.set(night ? 0xffee88 : 0x000000);
    mat.emissiveIntensity = night ? 1 : 0;
  }
  if (rainEnabled) {
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3 + 1] -= 60 * dt;
      if (rainPos[i * 3 + 1] < 0) rainPos[i * 3 + 1] = 100;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  if (physics) {
    physics.step(dt);
    const body = useMotorcycle ? physics.motorcycleBody : physics.carBody;
    if (inCar) {
      const maxSpeed = maxSpeedBase;
      const grip = rainEnabled ? 0.6 : 1;
      fuel = Math.max(0, fuel - Math.abs(carSpeed) * 0.01 * dt * 60);
    if (fuel <= 0) { carSpeed = 0; }
    if (landmarkList.length) {
      const st = landmarkList[0];
      const dd = Math.hypot(st.x - car.position.x, st.z - car.position.z);
      if (dd < 15) fuel = 100;
    }
    if (keys["w"] && fuel > 0) carSpeed = Math.min(maxSpeed * grip, carSpeed + 20 * grip * dt);
      else if (keys["s"]) carSpeed = Math.max(-maxSpeed / 2 * grip, carSpeed - 30 * grip * dt);
      else carSpeed *= 0.95;
      const steer = (keys["a"] ? 1 : 0) - (keys["d"] ? 1 : 0);
      carYaw += steer * 2.5 * dt * (Math.abs(carSpeed) / maxSpeed + 0.3);
      body.setRotation({ x: 0, y: Math.sin(carYaw / 2), z: 0, w: Math.cos(carYaw / 2) }, true);
      const fx = -Math.sin(carYaw);
      const fz = -Math.cos(carYaw);
      body.setLinvel({ x: fx * carSpeed, y: 0, z: fz * carSpeed }, true);
      const t = body.translation();
      const terrainY = terrain ? terrain.heightAt(t.x, t.z) : t.y;
      const offsetY = useMotorcycle ? 0.5 : 0.75;
      body.setTranslation({ x: t.x, y: terrainY + offsetY, z: t.z }, true);
      const r = body.rotation();
      car.position.set(t.x, terrainY + (useMotorcycle ? 0.5 : 0.75), t.z);
      car.quaternion.set(r.x, r.y, r.z, r.w);
  car.visible = !useMotorcycle;
      motorcycle.position.copy(car.position);
      motorcycle.quaternion.copy(car.quaternion);
      motorcycle.visible = useMotorcycle;

      if (minimap) minimap.update(car.position.x, car.position.z, carYaw);
      if (mp) mp.update(dt, car.position, carYaw);
      hud.textContent = "Speed: " + Math.abs(carSpeed).toFixed(1) + " m/s | Fuel: " + fuel.toFixed(0) + "% | Damage: " + damage.toFixed(0) + " | MaxSpeed: " + maxSpeedBase + (navPrompt ? " | Nav: " + navPrompt : "") + (missionActive ? " | Mission: " + (landmarkList[missionIndex % landmarkList.length]?.name ?? "") + " " + missionTimer.toFixed(0) + "s Score:" + missionScore : "") + (roomBrowserOpen && mp ? " | Rooms: " + mp.rooms.map((r: any) => r.room + "(" + r.count + ")").join(" ") : "") + (leaderboardOpen && mp ? " | LB: " + mp.leaderboard.map((r: any) => r.name + ":" + r.score).join(" ") : "") + " | F exit, H repair, O mission, B browser, T leaderboard, +/- speed";
      if (firstPerson) {
        const forward = new THREE.Vector3(-Math.sin(carYaw), 0, -Math.cos(carYaw));
        camera.position.copy(car.position).add(new THREE.Vector3(0, 1.2, 0));
        camera.lookAt(car.position.clone().add(forward.multiplyScalar(20)).add(new THREE.Vector3(0, 1.2, 0)));
        controls.target.copy(car.position);
      } else {
        controls.enabled = false;
        camera.position.set(car.position.x + 18, car.position.y + 12, car.position.z + 18);
        camera.lookAt(car.position);
        controls.target.copy(car.position);
      }
    } else {
      // on foot
      const speed = 6;
      const fwd = (keys["w"] ? 1 : 0) - (keys["s"] ? 1 : 0);
      const strafe = (keys["d"] ? 1 : 0) - (keys["a"] ? 1 : 0);
      player.position.x += (strafe * Math.cos(carYaw) + fwd * -Math.sin(carYaw)) * speed * dt;
      player.position.z += (strafe * -Math.sin(carYaw) + fwd * -Math.cos(carYaw)) * speed * dt;
      // face movement roughly
      // keep on terrain
      const terrainH = terrain ? terrain.heightAt(player.position.x, player.position.z) : player.position.y;
      player.position.y = terrainH + 1;
      hud.textContent = "On foot | Fuel: " + fuel.toFixed(0) + "% | Damage: " + damage.toFixed(0) + (navPrompt ? " | Nav: " + navPrompt : "") + (roomBrowserOpen && mp ? " | Rooms: " + mp.rooms.map((r: any) => r.room + "(" + r.count + ")").join(" ") : "") + (leaderboardOpen && mp ? " | LB: " + mp.leaderboard.map((r: any) => r.name + ":" + r.score).join(" ") : "") + " | F enter (near car)";
      controls.enabled = false;
      camera.position.set(player.position.x + 8, player.position.y + 6, player.position.z + 8);
      camera.lookAt(player.position);
      controls.target.copy(player.position);
    }
    controls.update();
  }
  // Chunk centers sit at y = 0, but the valley is ~1300 m up. Compare on XZ only.
  if (buildingsGroup) {
    for (const child of buildingsGroup.children as THREE.Mesh[]) {
      const center = child.userData.center as THREE.Vector3;
      const dx = camera.position.x - center.x, dz = camera.position.z - center.z;
      child.visible = dx * dx + dz * dz < 1000 * 1000;
    }
  }
  if (roadsGroup) {
    for (const child of roadsGroup.children as THREE.Mesh[]) {
      const center = child.userData.center as THREE.Vector3;
      const dx = camera.position.x - center.x, dz = camera.position.z - center.z;
      child.visible = dx * dx + dz * dz < 1200 * 1200;
    }
  }
  if (navRoute.length > 1) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < navRoute.length; i++) {
      const d = Math.hypot(navRoute[i].x - car.position.x, navRoute[i].z - car.position.z);
      if (d < bd) { bd = d; best = i; }
    }
    const idx = Math.min(best + 1, navRoute.length - 1);
    const p0 = navRoute[Math.max(0, idx - 1)];
    const p1 = navRoute[idx];
    const segAng = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const diff = ((segAng - carYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    if (Math.abs(diff) < 0.3) navPrompt = "straight";
    else if (diff > 0) navPrompt = "right";
    else navPrompt = "left";
  } else navPrompt = "";
  if (missionActive) {
    missionTimer -= dt;
    if (missionTimer <= 0) missionTimer = 60;
    if (landmarkList.length) {
      const lm = landmarkList[missionIndex % landmarkList.length];
      const d = Math.hypot(lm.x - car.position.x, lm.z - car.position.z);
      if (d < 12) { missionScore++; missionIndex++; missionTimer = 60; if (mp) mp.submitScore(localStorage.getItem("sitapaila_name") || "Player", missionScore); }
    }
  }
  if (replayRecording) {
    replayData.push({ x: car.position.x, y: car.position.y, z: car.position.z, yaw: carYaw });
  }
  if (replayPlaying && replayData.length) {
    const r = replayData[replayIndex];
    ghost.position.set(r.x, r.y, r.z);
    ghost.rotation.y = r.yaw;
    replayIndex++;
    if (replayIndex >= replayData.length) { replayPlaying = false; ghost.visible = false; }
  }
  audio.update(inCar ? carSpeed : 0);
  car.traverse((o: any) => { if (o.isMesh && o.material && o.material.color) o.material.color.setRGB(1, 1 - (damage / 100) * 0.8, 1 - (damage / 100) * 0.8); });
  if (traffic) traffic.update(dt);
  if (pedestrians) pedestrians.update(dt);
  eventTimer -= dt;
  if (eventTimer <= 0 && roadsData) {
    eventTimer = 60 + Math.random() * 60;
    const r = roadsData.roads[Math.floor(Math.random() * roadsData.roads.length)];
    const pt = r.coords[Math.floor(Math.random() * r.coords.length)];
    const x = pt[0], z = pt[1];
    const y = terrain ? terrain.heightAt(x, z) : 0;
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1), new THREE.MeshStandardMaterial({ color: 0xff8800 }));
    barrier.position.set(x, y + 0.5, z);
    scene.add(barrier);
    setTimeout(() => scene.remove(barrier), 30000);
  }
  for (const c of clouds) { c.position.x += 5 * dt; if (c.position.x > 1500) c.position.x = -1500; }
  for (let i = 0; i < trafficLights.length; i++) {
    const mat = (trafficLights[i].material as THREE.MeshStandardMaterial);
    const green = Math.floor(dayTime * 2 + i) % 2 === 0;
    if (green) { mat.color.set(0x00ff00); mat.emissive.set(0x003300); }
    else { mat.color.set(0xff0000); mat.emissive.set(0x330000); }
  }
  composer.render();
}
const menuEl = document.getElementById("menu");
const playBtn = document.getElementById("playBtn");
const carBtn = document.getElementById("carBtn");
const motoBtn = document.getElementById("motoBtn");
if (playBtn) playBtn.addEventListener("click", () => { started = true; if (menuEl) menuEl.style.display = "none"; audio.start(); });
if (carBtn) carBtn.addEventListener("click", () => { useMotorcycle = false; car.visible = true; motorcycle.visible = inCar; });
if (motoBtn) motoBtn.addEventListener("click", () => { useMotorcycle = true; car.visible = false; motorcycle.visible = inCar; });

const touchEl = document.getElementById("touch");
const touch2El = document.getElementById("touch2");
if ("ontouchstart" in window) {
  if (touchEl) touchEl.style.display = "block";
  if (touch2El) touch2El.style.display = "block";
}
document.querySelectorAll("#touch button, #touch2 button").forEach((btn) => {
  const key = btn.getAttribute("data-key");
  if (!key) return;
  btn.addEventListener("touchstart", (e) => {
    e.preventDefault();
    if (key === "f" || key === "m" || key === "p") {
      window.dispatchEvent(new KeyboardEvent("keydown", { key }));
    } else {
      keys[key] = true;
    }
  });
  btn.addEventListener("touchend", () => {
    if (!(key === "f" || key === "m" || key === "p")) keys[key] = false;
  });
});

if ("serviceWorker" in window.navigator) { window.navigator.serviceWorker.register("/sw.js").catch(() => {}); }
renderer.setAnimationLoop(animate);
