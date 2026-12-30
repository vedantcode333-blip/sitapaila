import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Terrain, flattenGround } from "./terrain/terrain";
import { buildRoads, pickSpawnPoint, DRIVABLE_HIGHWAYS, buildRoadSegGrid, distanceToRoadEdge } from "./roads/roads";
import { buildRoadMarkings } from "./roads/markings";
import { buildBuildings } from "./buildings/buildings";
import { buildLandmarks } from "./landmarks/landmarks";
import { BUDDHA_PARK_FOOTPRINT, BUDDHA_PARK_LEVEL, inParkGrounds } from "./landmarks/sites";
import { createPhysics, addBuildingColliders, addRemoteVehicle, moveRemoteVehicle, PhysicsWorld } from "./physics/physics";
import { Minimap } from "./ui/minimap";
import { MapPanel } from "./ui/mapPanel";
import { buildVegetation } from "./vegetation/vegetation";
import { buildStreetlights } from "./props/props";
import { AudioEngine } from "./audio/audio";
import { TrafficManager } from "./traffic/traffic";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { prepareVehicle, setupVehicleLoader, fitCarModel } from "./vehicles/vehicleUtils";
import { t, setLang, lang } from "./i18n/i18n";
import { PedestrianManager } from "./pedestrians/pedestrians";
import { buildWater } from "./water/water";
import { Navigator } from "./navigation/navigation";
import { MultiplayerClient } from "./multiplayer/client";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const app = document.getElementById("app")!;
const hud = document.getElementById("hud")!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const isMobile = /Mobi|Android|iPhone|iPad/i.test(window.navigator.userAgent) || (window.innerWidth < 768 && "ontouchstart" in window);
renderer.shadowMap.enabled = !isMobile;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
app.appendChild(renderer.domElement);
renderer.domElement.setAttribute("role", "img");
renderer.domElement.setAttribute("aria-label", "Sitapaila 3D open world game view");
hud.setAttribute("role", "status");
hud.setAttribute("aria-live", "polite");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87aecd);
scene.fog = new THREE.Fog(0xbfd3e0, 300, 2600);
// image-based lighting for realistic metal, glass and paint reflections
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 5000);
camera.position.set(0, 120, 200);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);

const sun = new THREE.DirectionalLight(0xfff4e0, 1.5);
sun.position.set(200, 400, 100);
sun.castShadow = !isMobile;
sun.shadow.mapSize.set(2048, 2048);
// tight shadow box that follows the player, for crisp shadows
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 700;
sun.shadow.camera.left = -85;
sun.shadow.camera.right = 85;
sun.shadow.camera.top = 85;
sun.shadow.camera.bottom = -85;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.06;
sun.shadow.radius = 2.5;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);
scene.add(sun.target);
const ambient = new THREE.AmbientLight(0xffffff, 0.22);
scene.add(ambient);
const hemi = new THREE.HemisphereLight(0xb9d9f2, 0x4a5a35, 0.45);
scene.add(hemi);

// Graded sky dome: warm haze at the horizon, deeper blue above, and a small sun glow.
// A flat background colour is what makes a scene look like a cartoon.
const skyUniforms = {
  topColor: { value: new THREE.Color(0x8fb9d9) },
  horizonColor: { value: new THREE.Color(0xc8d8e2) },
  sunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
};
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(4200, 32, 20),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      varying vec3 vWorld;
      void main() {
        vec3 d = normalize(vWorld - cameraPosition);
        float h = pow(max(d.y, 0.0), 0.72);
        vec3 c = mix(horizonColor, topColor, h);
        float glow = pow(max(dot(d, sunDir), 0.0), 180.0);
        c += vec3(1.0, 0.93, 0.78) * glow * 1.4;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }),
);
skyDome.frustumCulled = false;
scene.add(skyDome);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.07, 0.45, 1.0);
composer.addPass(bloomPass);
composer.addPass(new SMAAPass(window.innerWidth, window.innerHeight));
composer.addPass(new OutputPass());

let terrain: Terrain | null = null;
let physics: PhysicsWorld | null = null;
let minimap: Minimap | null = null;
let mapPanel: MapPanel | null = null;
let mapOpen = false;
let mp: MultiplayerClient | null = null;
let buildingsGroup: THREE.Group | null = null;
let roadsGroup: THREE.Group | null = null;
const audio = new AudioEngine();
let traffic: TrafficManager | null = null;
let pedestrians: PedestrianManager | null = null;
let roadsData: any = null;
let roadGridRef: ReturnType<typeof buildRoadSegGrid> | null = null;
let spawnPoint = { x: 0, z: 0, yaw: 0 };
let cameraSnapped = false;
const CAM_DIST = 9.5;
const CAM_HEIGHT = 3.6;
const CAR_OFFSET = 0.78;
const MOTO_OFFSET = 0.92;
const carTints: { mat: THREE.MeshStandardMaterial; base: THREE.Color }[] = [];
let damageTint = -1;
const DAMAGE_RED = new THREE.Color(0.85, 0.12, 0.08);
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
let maxSpeedBase = 88.9; // car top speed in m/s (about 320 km/h)
let bikeMaxSpeedBase = 38.9; // bike top speed in m/s (about 140 km/h)
const remoteBodies = new Map<string, { body: ReturnType<typeof addRemoteVehicle>; kind: string }>();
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
  // (0, 0) is not on a road; ignore old or default states saved there.
  if (!s || (s.x === 0 && s.z === 0)) return;
  if (physics) {
    const body = useMotorcycle ? physics.motorcycleBody : physics.carBody;
    body.setTranslation({ x: s.x, y: s.y, z: s.z }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    // keep the parked vehicle from staying behind and teleporting the player later
    const other = useMotorcycle ? physics.carBody : physics.motorcycleBody;
    other.setTranslation({ x: s.x, y: s.y, z: s.z }, true);
    other.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }
  car.position.set(s.x, s.y, s.z);
  carYaw = s.yaw ?? 0;
  carSpeed = 0;
  damage = s.damage ?? 0;
  dayTime = s.dayTime ?? dayTime;
  // the vehicle comes from the start screen only, a saved state never changes it
  inCar = s.inCar ?? true;
  car.visible = !useMotorcycle;
  motorcycle.position.copy(car.position);
  motorcycle.quaternion.copy(car.quaternion);
  motorcycle.visible = useMotorcycle && inCar;
  player.visible = !inCar;
  updateExitLabel();
  snapCameraBehindVehicle();
}

/** Put the chase camera right behind the vehicle at once. Stops a black or far view after a teleport or switch. */
function snapCameraBehindVehicle() {
  const fx = -Math.sin(carYaw), fz = -Math.cos(carYaw);
  camera.position.set(
    car.position.x - fx * CAM_DIST,
    car.position.y + CAM_HEIGHT,
    car.position.z - fz * CAM_DIST,
  );
  const ground = terrain ? terrain.heightAt(camera.position.x, camera.position.z) + 0.8 : -Infinity;
  if (camera.position.y < ground) camera.position.y = ground;
  const aimX = car.position.x + fx * 2.2;
  const aimZ = car.position.z + fz * 2.2;
  camera.lookAt(aimX, car.position.y + 1.1, aimZ);
  controls.target.set(aimX, car.position.y + 1.1, aimZ);
  cameraSnapped = true;
}

/** Move the rider to the other vehicle in place, keep the heading, and reset the camera. */
function switchVehicle(toMotorcycle: boolean) {
  // locked for the whole session once the game has started
  if (vehicleLocked) return;
  if (toMotorcycle === useMotorcycle) return;
  useMotorcycle = toMotorcycle;
  carSpeed = 0;
  if (physics) {
    const body = toMotorcycle ? physics.motorcycleBody : physics.carBody;
    const y = (terrain ? terrain.heightAt(car.position.x, car.position.z) : car.position.y) + (toMotorcycle ? MOTO_OFFSET : CAR_OFFSET);
    body.setTranslation({ x: car.position.x, y, z: car.position.z }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setRotation({ x: 0, y: Math.sin(carYaw / 2), z: 0, w: Math.cos(carYaw / 2) }, true);
  }
  car.position.y = (terrain ? terrain.heightAt(car.position.x, car.position.z) : car.position.y) + (toMotorcycle ? MOTO_OFFSET : CAR_OFFSET);
  car.visible = !toMotorcycle;
  motorcycle.position.copy(car.position);
  motorcycle.quaternion.copy(car.quaternion);
  motorcycle.visible = toMotorcycle && inCar;
  snapCameraBehindVehicle();
}
function saveState() {
  const state = {
    x: car.position.x, y: car.position.y, z: car.position.z,
    yaw: carYaw, damage, dayTime, useMotorcycle, inCar,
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
const trafficLights: THREE.Mesh[] = [];

/** Playable area: 3 km around Sitapaila (world origin). */
const SITAPAILA_RADIUS = 3000;
function insideSitapaila(x: number, z: number): boolean {
  return x * x + z * z <= SITAPAILA_RADIUS * SITAPAILA_RADIUS;
}
/** Keep only the road points inside the radius, so no road runs out of the map. */
function clipRoads(roads: any[]): any[] {
  const out: any[] = [];
  for (const r of roads) {
    if (!Array.isArray(r.coords)) continue;
    const coords = r.coords.filter((c: [number, number]) => Array.isArray(c) && insideSitapaila(c[0], c[1]));
    if (coords.length < 2) continue;
    out.push({ ...r, coords });
  }
  return out;
}
function clipAreas(areas: any[]): any[] {
  return areas.filter((a) => Array.isArray(a.coords) && a.coords.some((c: [number, number]) => insideSitapaila(c[0], c[1])));
}

/** "buddha_park" -> "Buddha Park" for map labels. */
function prettyName(n: string): string {
  return String(n || "").replace(/_/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Start the game at a road point picked on the map. */
function teleportTo(x: number, z: number, yaw: number) {
  const offsetY = useMotorcycle ? MOTO_OFFSET : CAR_OFFSET;
  const y = (terrain ? terrain.heightAt(x, z) : 0) + offsetY;
  carYaw = yaw;
  carSpeed = 0;
  car.position.set(x, y, z);
  car.quaternion.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
  motorcycle.position.copy(car.position);
  motorcycle.quaternion.copy(car.quaternion);
  if (physics) {
    for (const body of [physics.carBody, physics.motorcycleBody]) {
      body.setTranslation({ x, y, z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    }
  }
  snapCameraBehindVehicle();
  if (minimap) minimap.update(x, z, yaw);
}

/** Draw a road route from the vehicle to a place picked on the map. */
function navigateTo(x: number, z: number) {
  if (!navigator) return;
  const path = navigator.route(car.position.x, car.position.z, x, z);
  if (navLine) { scene.remove(navLine); navLine.geometry.dispose(); navLine = null; }
  navRoute = path;
  if (minimap) minimap.setRoute(path);
  if (!path.length) { navPrompt = ""; hud.textContent = "No road route to that place."; return; }
  const pts = path.map((p: any) => new THREE.Vector3(p.x, (terrain ? terrain.heightAt(p.x, p.z) : 0) + 0.5, p.z));
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  navLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x00ff00 }));
  scene.add(navLine);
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
  // level the ground under the Buddha Park to its real footprint before the terrain is built
  flattenGround(heights, demMeta, BUDDHA_PARK_FOOTPRINT, BUDDHA_PARK_LEVEL, 30);
  terrain = new Terrain(demMeta, heights);
  // Only Sitapaila: 3 km around the world origin.
  const roads = clipRoads(roadsRes.roads);
  // segment grid, so a building can check the road close to it only
  const roadGrid = buildRoadSegGrid(roads);
  roadGridRef = roadGrid;
  const landmarks = lmRes.landmarks.filter((l: any) => insideSitapaila(l.x, l.z));
  // keep the landmark grounds free of houses so the stupa and the park are visible
  const SITE_CLEARANCE: Record<string, number> = { temple: 62, monastery: 62, colony: 48 };
  const buildings = clipAreas(bldRes.buildings).filter((b: any) => {
    let minx = Infinity, minz = Infinity, maxx = -Infinity, maxz = -Infinity;
    for (const c of b.coords) {
      if (c[0] < minx) minx = c[0];
      if (c[0] > maxx) maxx = c[0];
      if (c[1] < minz) minz = c[1];
      if (c[1] > maxz) maxz = c[1];
    }
    const cx = (minx + maxx) / 2, cz = (minz + maxz) / 2;
    // the whole Buddha Park outline (plus a margin) stays free of houses
    if (inParkGrounds(cx, cz, 16)) return false;
    // no house may sit on, or too close to, the asphalt
    if (distanceToRoadEdge(roadGrid, minx, minz, maxx, maxz) < 0.6) return false;
    return !landmarks.some((lm: any) => Math.hypot(lm.x - cx, lm.z - cz) < (SITE_CLEARANCE[lm.type] ?? 45));
  });
  terrain.applyUrbanTint(buildings);
  scene.add(terrain.mesh);
  spawnPoint = pickSpawnPoint(roads, buildings);
  physics = await createPhysics(terrain, spawnPoint);
  // solid walls: buildings near a road block the car instead of letting it drive through
  addBuildingColliders(physics.world, buildings, terrain, roads);
  mp = new MultiplayerClient(scene, (p) => {
    if (p.x === 0 && p.z === 0) return; // server default before the first save
    const py = Math.max(p.y, terrain!.heightAt(p.x, p.z) + (useMotorcycle ? MOTO_OFFSET : CAR_OFFSET));
    if (physics) {
      const body = useMotorcycle ? physics.motorcycleBody : physics.carBody;
      body.setTranslation({ x: p.x, y: py, z: p.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    car.position.set(p.x, py, p.z);
    carYaw = p.yaw;
    carSpeed = 0;
    cameraSnapped = false;
  });
  // place car at physics body start
  car.position.copy(physics.carBody.translation() as any);
  carYaw = spawnPoint.yaw;
  const gltfLoader = setupVehicleLoader();
  try {
    const carGltf: any = await new Promise((res, rej) => gltfLoader.load("/assets/vehicles/car.glb", res, undefined, rej));
    // Ferrari model from the three.js examples (Draco compressed glb), fitted to a real car size
    const carModel = carGltf.scene;
    fitCarModel(carModel, CAR_OFFSET);
    prepareVehicle(carModel, "car");
    carWheels.length = 0;
    for (const name of ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]) {
      const node = carModel.getObjectByName(name);
      if (node) carWheels.push({ node, baseX: node.rotation.x });
    }
    const seenMats = new Set<THREE.Material>();
    carModel.traverse((o: any) => {
      if (!o.isMesh || !o.material) return;
      for (const mat of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.MeshStandardMaterial[]) {
        if (!mat || !mat.color || seenMats.has(mat)) continue;
        seenMats.add(mat);
        carTints.push({ mat, base: mat.color.clone() });
      }
    });
    car.add(carModel);
  } catch (e) { console.error("car model load failed", e); }

  try {
    const bikeGltf: any = await new Promise((res, rej) => gltfLoader.load("/assets/vehicles/bike.glb", res, undefined, rej));
    const bikeModel = bikeGltf.scene;
    bikeModel.scale.setScalar(1);
    bikeModel.rotation.y = Math.PI;
    const bbox = new THREE.Box3().setFromObject(bikeModel);
    const bcenter = bbox.getCenter(new THREE.Vector3());
    bikeModel.position.sub(bcenter);
    prepareVehicle(bikeModel, "bike");
    motorcycle.add(bikeModel);
  } catch (e) { console.error("bike model load failed", e); }
  loadState();
  if (mp) mp.loadState((s: any) => { if (s) applyState(s); });
  // start the camera behind the car at the spawn point
  camera.position.set(car.position.x + Math.sin(carYaw) * CAM_DIST, car.position.y + CAM_HEIGHT, car.position.z + Math.cos(carYaw) * CAM_DIST);
  camera.lookAt(car.position.x, car.position.y + 1, car.position.z);
  controls.target.set(car.position.x, car.position.y + 1, car.position.z);
  cameraSnapped = true;
  physics.onCollision((h1, h2) => {
    const handles = [physics!.carBody.collider(0).handle, physics!.motorcycleBody.collider(0).handle];
    if (handles.includes(h1) || handles.includes(h2)) {
      if (Math.abs(carSpeed) > 8) { damage = Math.min(100, damage + Math.abs(carSpeed) * 0.3); audio.playCollision(); }
    }
  });

  roadsData = { ...roadsRes, roads };
  const rg = buildRoads(roads, terrain);
  roadsGroup = rg;
  scene.add(rg);
  scene.add(buildRoadMarkings(roads, terrain));
  const sl = buildStreetlights(roads, terrain, scene);
  streetLamps = sl.lamps;
  navigator = new Navigator();
  navigator.build(roads);
  const drivableRoads = roads.filter((r: any) => DRIVABLE_HIGHWAYS.has(r.highway));
  traffic = new TrafficManager(scene, terrain, drivableRoads, navigator);
  pedestrians = new PedestrianManager(scene, terrain, roads);
  const minimapBounds = {
    minX: Math.max(demMeta.minX, -SITAPAILA_RADIUS), maxX: Math.min(demMeta.maxX, SITAPAILA_RADIUS),
    minZ: Math.max(demMeta.minZ, -SITAPAILA_RADIUS), maxZ: Math.min(demMeta.maxZ, SITAPAILA_RADIUS),
  };
  const mapLandmarks = landmarks.map((l: any) => ({ name: prettyName(l.name), x: l.x, z: l.z }));
  minimap = new Minimap(drivableRoads, minimapBounds, mapLandmarks, { onOpen: () => mapPanel?.open() });
  mapPanel = new MapPanel({
    // only roads that have asphalt in the 3D world can be picked
    roads: drivableRoads.map((r: any) => ({ coords: r.coords, highway: r.highway, name: r.name })),
    landmarks: mapLandmarks,
    bounds: minimapBounds,
    player: () => ({ x: car.position.x, z: car.position.z, yaw: carYaw }),
    onStart: (x: number, z: number, yaw: number) => {
      if (!vehicleLocked) {
        switchVehicle(selectedVehicle === "motorcycle");
        vehicleLocked = true;
      }
      teleportTo(x, z, yaw);
      // reset (R) now goes back to the start point picked on the map
      spawnPoint = { x, z, yaw };
      if (!started) {
        started = true;
        document.body.classList.add("playing");
        if (menuEl) menuEl.style.display = "none";
        audio.start();
      }
    },
    onRoute: (x: number, z: number) => navigateTo(x, z),
    onOpenChange: (open: boolean) => {
      mapOpen = open;
      for (const k of Object.keys(keys)) keys[k] = false;
      if (!open) cameraSnapped = false;
    },
  });
  buildLandmarks(landmarks, terrain, scene);

  const bg = buildBuildings(buildings, terrain);
  buildingsGroup = bg;
  scene.add(bg);

  landmarkList = landmarks;
  const vegRes = await fetch("data/vegetation.json").then((r) => r.json());
  fetch("data/water.json").then((r) => r.json()).then((wRes) => buildWater(clipAreas(wRes.water), terrain as any, scene)).catch(() => {});
  buildVegetation(clipAreas(vegRes.vegetation), terrain, scene);

  fetch("mods/mod.json").then((r) => r.json()).then((mod) => {
    if (mod.carColor) car.traverse((o: any) => { if (o.isMesh && o.material) o.material.color?.set(mod.carColor); });
    if (mod.maxSpeedBase) maxSpeedBase = mod.maxSpeedBase;
    if (mod.bikeMaxSpeedBase) bikeMaxSpeedBase = mod.bikeMaxSpeedBase;
  }).catch(() => {});
  hud.textContent = "Sitapaila loaded (3 km). Roads:" + roads.length + " Buildings:" + buildings.length + " | WASD drive, R reset";
}

window.addEventListener("beforeunload", saveState);
load().catch((e) => { console.error(e); hud.textContent = "Load error: " + e; });

// wheels of the imported car, spun by the distance the car moves
const carWheels: { node: THREE.Object3D; baseX: number }[] = [];
let carSpin = 0;

// car
const car = new THREE.Group();
scene.add(car);
const headlights: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
  const hl = new THREE.SpotLight(0xffffff, 0, 80, Math.PI / 8, 0.4, 1);
  hl.position.set(side * 0.62, 0.72, -2.05);
  const target = new THREE.Object3D();
  target.position.set(side * 0.62, 0.4, -25);
  car.add(hl);
  car.add(target);
  hl.target = target;
  hl.castShadow = true;
  headlights.push(hl);
}
let carSpeed = 0;
let carYaw = 0;
let inCar = true;
// steering and suspension state, used by the vehicle model
let steerAngle = 0;
let bodyRoll = 0;
let bodyPitch = 0;
/** Vehicle picked on the start screen. It cannot change until the page reloads. */
type VehicleKind = "car" | "motorcycle";
let selectedVehicle: VehicleKind = "car";
let vehicleLocked = false;
const player = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.2, 8, 16), new THREE.MeshStandardMaterial({ color: 0x2244aa }));
player.visible = false;
scene.add(player);
const motorcycle = new THREE.Group();
motorcycle.visible = false;
scene.add(motorcycle);
let useMotorcycle = false;
const keys: Record<string, boolean> = {};
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && mapOpen) { mapPanel?.close(); return; }
  if (e.key.toLowerCase() === "g" && !e.repeat) { mapPanel?.toggle(); return; }
  if (mapOpen) return;
  keys[e.key.toLowerCase()] = true;   if (e.key.toLowerCase() === "r") {
      carSpeed = 0; carYaw = spawnPoint.yaw; damage = 0;
      const ry = terrain ? terrain.heightAt(spawnPoint.x, spawnPoint.z) + (useMotorcycle ? MOTO_OFFSET : CAR_OFFSET) : 5;
      if (physics) {
        for (const body of [physics.carBody, physics.motorcycleBody]) {
          body.setTranslation({ x: spawnPoint.x, y: ry, z: spawnPoint.z }, true);
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
      car.position.set(spawnPoint.x, ry, spawnPoint.z);
      motorcycle.position.copy(car.position);
      snapCameraBehindVehicle();
    }
  if (e.key.toLowerCase() === "p") { rainEnabled = !rainEnabled; rain.visible = rainEnabled; }
  if (e.key.toLowerCase() === "h") { damage = 0; }
  if (e.key.toLowerCase() === "l") { setLang(lang() === "en" ? "ne" : "en"); }
  if (e.key.toLowerCase() === "v") { firstPerson = !firstPerson; }
  if (e.key.toLowerCase() === "j") {
    replayRecording = !replayRecording;
    if (replayRecording) { replayData = []; replayPlaying = false; ghost.visible = false; }
  }
  if (e.key.toLowerCase() === "m") {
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
    if (landmarkList.length) {
      const lm = landmarkList[navDestIndex % landmarkList.length];
      navDestIndex++;
      navigateTo(lm.x, lm.z);
    }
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
    updateExitLabel();
  } });
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

const camGoal = new THREE.Vector3();
const camAim = new THREE.Vector3();
function updateChaseCamera(dt: number, focus: THREE.Vector3, yaw: number) {
  controls.enabled = false;
  camGoal.set(focus.x + Math.sin(yaw) * CAM_DIST, focus.y + CAM_HEIGHT, focus.z + Math.cos(yaw) * CAM_DIST);
  const groundGoal = terrain ? terrain.heightAt(camGoal.x, camGoal.z) + 1.4 : -Infinity;
  if (camGoal.y < groundGoal) camGoal.y = groundGoal;
  // on a slope the ground between the camera and the car can hide the view: lift the camera
  if (terrain) {
    const mid = terrain.heightAt((focus.x + camGoal.x) / 2, (focus.z + camGoal.z) / 2) + 2.4;
    if (camGoal.y < mid) camGoal.y = mid;
  }
  if (!cameraSnapped) {
    camera.position.copy(camGoal);
    cameraSnapped = true;
  } else {
    camera.position.lerp(camGoal, 1 - Math.exp(-dt * 5));
  }
  const ground = terrain ? terrain.heightAt(camera.position.x, camera.position.z) + 0.6 : -Infinity;
  if (camera.position.y < ground) camera.position.y = ground;
  camAim.set(focus.x - Math.sin(yaw) * 2.2, focus.y + 1.1, focus.z - Math.cos(yaw) * 2.2);
  camera.lookAt(camAim);
  controls.target.copy(camAim);
}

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
let dbgLastStart = 0;
function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!started) { composer.render(); return; }
  dayTime = (dayTime + dt / 900) % 1;
  const sunAngle = dayTime * Math.PI * 2;
  const daylight = Math.max(0, Math.sin(sunAngle));
  const focus = inCar ? car.position : player.position;
  sun.position.set(focus.x + Math.cos(sunAngle) * 240 - 170, focus.y + Math.max(40, Math.sin(sunAngle) * 190 + 70), focus.z + Math.sin(sunAngle) * 150 + 40);
  sun.target.position.copy(focus);
  sun.target.updateMatrixWorld();
  sun.intensity = 0.12 + 1.85 * daylight;
  ambient.intensity = 0.08 + 0.14 * daylight;
  hemi.intensity = 0.12 + 0.34 * daylight;
  scene.environmentIntensity = 0.18 + 0.28 * daylight;
  const skyDay = new THREE.Color(0x7fb0d6), skyNight = new THREE.Color(0x060a18);
  const horizonDay = new THREE.Color(0xc9dae5), horizonNight = new THREE.Color(0x0e1728);
  skyUniforms.topColor.value.copy(skyNight).lerp(skyDay, daylight);
  skyUniforms.horizonColor.value.copy(horizonNight).lerp(horizonDay, daylight);
  skyUniforms.sunDir.value.copy(sun.position).sub(focus).normalize();
  skyDome.position.set(camera.position.x, 0, camera.position.z);
  scene.fog = new THREE.Fog(skyUniforms.horizonColor.value.clone(), 260 + 70 * daylight, 2400);
  const night = daylight < 0.2;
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
    // remote players are kinematic boxes, so two cars hit each other and never pass through
    if (mp) {
      for (const r of mp.remotes.values()) {
        let rec = remoteBodies.get(r.id);
        if (!rec || rec.kind !== r.kind) {
          if (rec) physics.world.removeRigidBody(rec.body);
          rec = {
            body: addRemoteVehicle(physics.world, r.kind, r.mesh.position.x, r.mesh.position.y, r.mesh.position.z, r.yaw),
            kind: r.kind,
          };
          remoteBodies.set(r.id, rec);
        }
        moveRemoteVehicle(rec.body, r.mesh.position.x, r.mesh.position.y, r.mesh.position.z, r.yaw);
      }
      for (const [id, rec] of remoteBodies) {
        if (!mp.remotes.has(id)) { physics.world.removeRigidBody(rec.body); remoteBodies.delete(id); }
      }
    }
    physics.step(dt);
    const body = useMotorcycle ? physics.motorcycleBody : physics.carBody;
    if (inCar) {
      const grip = rainEnabled ? 0.62 : 1;
      // grass and dirt are not asphalt: the car loses grip, engine push and top speed off the road
      const offRoad = roadGridRef ? distanceToRoadEdge(roadGridRef, car.position.x - 0.7, car.position.z - 0.7, car.position.x + 0.7, car.position.z + 0.7) > 0.15 : false;
      // each vehicle has its real top speed: about 320 km/h for the car, 140 km/h for the bike
      const topSpeed = (useMotorcycle ? bikeMaxSpeedBase : maxSpeedBase) * grip * (offRoad ? 0.55 : 1);
      const topKmh = topSpeed * 3.6;
      const reverseMax = (useMotorcycle ? 5.5 : 9) * grip;
      // about three minutes per tank at full speed
      fuel = Math.max(0, fuel - (0.05 + Math.abs(carSpeed) * 0.012) * dt);
      // refuel at any landmark
      for (const lm of landmarkList) {
        if (Math.abs(lm.x - car.position.x) < 40 && Math.abs(lm.z - car.position.z) < 40) { fuel = 100; break; }
      }
      // slope under the wheels: uphill slows the car, downhill speeds it up
      const fx0 = -Math.sin(carYaw), fz0 = -Math.cos(carYaw);
      const slopeReach = 4.5;
      const hAhead = terrain ? terrain.heightAt(car.position.x + fx0 * slopeReach, car.position.z + fz0 * slopeReach) : 0;
      const hBehind = terrain ? terrain.heightAt(car.position.x - fx0 * slopeReach, car.position.z - fz0 * slopeReach) : 0;
      const slope = (hAhead - hBehind) / (2 * slopeReach);
      // engine curve: strong at low speed and fading to zero at the top speed
      if (fuel > 0 && keys["w"]) {
        const ratio = Math.min(1, Math.abs(carSpeed) / Math.max(1, topSpeed));
        carSpeed += (useMotorcycle ? 12 : 9.6) * grip * (offRoad ? 0.6 : 1) * Math.max(0, 1 - ratio * ratio) * dt;
      } else if (keys["s"]) {
        if (carSpeed > 0.4) carSpeed -= (useMotorcycle ? 14 : 12) * grip * dt;
        else carSpeed = Math.max(-reverseMax, carSpeed - 3.4 * grip * dt);
      } else {
        carSpeed *= Math.exp(-dt * 0.7);
        if (Math.abs(carSpeed) < 0.12) carSpeed = 0;
      }
      // gravity along the slope plus air drag
      carSpeed -= 9.81 * slope * dt * 0.55;
      carSpeed -= Math.sign(carSpeed) * 0.00012 * carSpeed * carSpeed * dt;
      if (offRoad) carSpeed *= Math.exp(-dt * 0.35);
      carSpeed = Math.max(-reverseMax, Math.min(topSpeed, carSpeed));
      // bicycle steering with a grip limit, so a fast car stays stable
      const steerInput = (keys["a"] ? 1 : 0) - (keys["d"] ? 1 : 0);
      const maxSteer = (useMotorcycle ? 0.55 : 0.62) / (1 + Math.abs(carSpeed) * 0.045);
      steerAngle += (steerInput * maxSteer - steerAngle) * Math.min(1, dt * 10);
      const wheelbase = useMotorcycle ? 1.45 : 2.65;
      let yawRate = (carSpeed / wheelbase) * Math.tan(steerAngle);
      const yawCap = (useMotorcycle ? 8 : 10) / Math.max(3, Math.abs(carSpeed));
      yawRate = Math.max(-yawCap, Math.min(yawCap, yawRate));
      carYaw += yawRate * dt;
      body.setRotation({ x: 0, y: Math.sin(carYaw / 2), z: 0, w: Math.cos(carYaw / 2) }, true);
      const fx = -Math.sin(carYaw);
      const fz = -Math.cos(carYaw);
      body.setLinvel({ x: fx * carSpeed, y: 0, z: fz * carSpeed }, true);
      const beforeX = car.position.x, beforeZ = car.position.z;
      const t = body.translation();
      // a wall stops the car: when the body hardly moved, lose the speed
      const moved = Math.hypot(t.x - beforeX, t.z - beforeZ);
      const wanted = Math.abs(carSpeed) * dt;
      if (wanted > 0.02 && moved < wanted * 0.45) carSpeed *= 0.25;
      const terrainY = terrain ? terrain.heightAt(t.x, t.z) : t.y;
      const offsetY = useMotorcycle ? MOTO_OFFSET : CAR_OFFSET;
      body.setTranslation({ x: t.x, y: terrainY + offsetY, z: t.z }, true);
      car.position.set(t.x, terrainY + offsetY, t.z);
      // body pitch on a slope and lean in a turn
      const targetRoll = Math.max(-0.11, Math.min(0.11, -yawRate * Math.abs(carSpeed) * 0.03));
      const targetPitch = Math.max(-0.1, Math.min(0.1, Math.atan(slope) * 0.8 * (carSpeed < 0 ? -1 : 1)));
      bodyRoll += (targetRoll - bodyRoll) * Math.min(1, dt * 6);
      bodyPitch += (targetPitch - bodyPitch) * Math.min(1, dt * 6);
      car.quaternion.setFromEuler(new THREE.Euler(bodyPitch, carYaw, bodyRoll, "YXZ"));
      // spin the wheels by the distance driven (wheel radius about 0.34 m)
      carSpin -= (carSpeed * dt) / 0.34;
      for (const w of carWheels) w.node.rotation.x = w.baseX + carSpin;
  car.visible = !useMotorcycle;
      motorcycle.position.copy(car.position);
      motorcycle.quaternion.copy(car.quaternion);
      motorcycle.visible = useMotorcycle;

      if (minimap) minimap.update(car.position.x, car.position.z, carYaw);
      if (mp) mp.update(dt, car.position, carYaw, useMotorcycle ? "motorcycle" : "car");
      const touchMode = document.body.classList.contains("has-touch");
      hud.textContent = "Speed " + (Math.abs(carSpeed) * 3.6).toFixed(0) + " km/h | Fuel " + fuel.toFixed(0) + "% | Damage " + damage.toFixed(0) + (offRoad ? " | Off road" : "") + (fuel <= 0 ? " | Tank empty: stop at a landmark to refuel" : fuel < 15 ? " | Fuel low" : "") + (navPrompt ? " | Nav " + navPrompt : "") + (missionActive ? " | Mission " + (landmarkList[missionIndex % landmarkList.length]?.name ?? "") + " " + missionTimer.toFixed(0) + "s Score " + missionScore : "") + (roomBrowserOpen && mp ? " | Rooms: " + mp.rooms.map((r: any) => r.room + "(" + r.count + ")").join(" ") : "") + (leaderboardOpen && mp ? " | LB: " + mp.leaderboard.map((r: any) => r.name + ":" + r.score).join(" ") : "") + (touchMode ? "" : " | WASD drive · R reset · G map · F exit · H repair · O mission · N nav");
      updateSpeedo(Math.abs(carSpeed) * 3.6, topKmh, carSpeed < -0.3 ? "R" : "D");
      if (firstPerson) {
        cameraSnapped = false;
        const forward = new THREE.Vector3(-Math.sin(carYaw), 0, -Math.cos(carYaw));
        camera.position.copy(car.position).add(new THREE.Vector3(0, 1.25, 0));
        camera.lookAt(car.position.clone().add(forward.multiplyScalar(20)).add(new THREE.Vector3(0, 1.25, 0)));
        controls.target.copy(car.position);
      } else {
        updateChaseCamera(dt, car.position, carYaw);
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
      hud.textContent = "On foot | Fuel " + fuel.toFixed(0) + "% | Damage " + damage.toFixed(0) + (navPrompt ? " | Nav " + navPrompt : "") + (roomBrowserOpen && mp ? " | Rooms: " + mp.rooms.map((r: any) => r.room + "(" + r.count + ")").join(" ") : "") + (leaderboardOpen && mp ? " | LB: " + mp.leaderboard.map((r: any) => r.name + ":" + r.score).join(" ") : "") + (document.body.classList.contains("has-touch") ? " | GAS/BRAKE walk" : " | WASD walk · F enter (near car)");
      updateSpeedo(0, (useMotorcycle ? bikeMaxSpeedBase : maxSpeedBase) * 3.6, "P");
      updateChaseCamera(dt, player.position, carYaw);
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
    // heading of the next route segment; the vehicle drives along local -z
    const segAng = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
    const diff = ((segAng - carYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    // a larger yaw turns left, so a positive difference means the route bends left
    if (Math.abs(diff) < 0.3) navPrompt = "straight";
    else if (diff > 0) navPrompt = "left";
    else navPrompt = "right";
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
  const tint = Math.min(1, damage / 100) * 0.65;
  if (tint !== damageTint) {
    damageTint = tint;
    for (const e of carTints) e.mat.color.copy(e.base).lerp(DAMAGE_RED, tint);
  }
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
  for (let i = 0; i < trafficLights.length; i++) {
    const mat = (trafficLights[i].material as THREE.MeshStandardMaterial);
    const green = Math.floor(dayTime * 2 + i) % 2 === 0;
    if (green) { mat.color.set(0x00ff00); mat.emissive.set(0x003300); }
    else { mat.color.set(0xff0000); mat.emissive.set(0x330000); }
  }
  composer.render();
}
let debugCam: { x: number; y: number; z: number; lx: number; ly: number; lz: number } | null = null;
const menuEl = document.getElementById("menu");
const playBtn = document.getElementById("playBtn");
const carBtn = document.getElementById("carBtn");
const motoBtn = document.getElementById("motoBtn");
/** The touch action button says Exit in the vehicle and Enter on foot. */
function updateExitLabel() {
  const btn = document.querySelector<HTMLButtonElement>('#actions button[data-key="f"]');
  if (btn) btn.textContent = inCar ? "Exit" : "Enter";
}
function pickVehicle(kind: VehicleKind) {
  if (vehicleLocked) return;
  selectedVehicle = kind;
  carBtn?.classList.toggle("selected", kind === "car");
  motoBtn?.classList.toggle("selected", kind === "motorcycle");
}

const speedArc = document.getElementById("speedArc") as SVGPathElement | null;
const needle = document.getElementById("needle");
const spNum = document.getElementById("spNum");
const spLimit = document.getElementById("spLimit");

/** Drive the speed dial: needle, arc, number and gear letter. */
function updateSpeedo(kmh: number, topKmh: number, gear: string) {
  // the dial spans the top speed of the chosen vehicle, rounded up to 20 km/h
  const maxScale = Math.max(20, Math.ceil(topKmh / 20) * 20);
  const frac = Math.max(0, Math.min(1, kmh / maxScale));
  if (needle) needle.setAttribute("transform", "rotate(" + (-90 + frac * 180).toFixed(2) + " 60 62)");
  if (speedArc) {
    speedArc.setAttribute("stroke-dasharray", (frac * 100).toFixed(1) + " 100");
    speedArc.setAttribute("stroke", frac > 0.92 ? "#ff8a3d" : "#5ad1ff");
  }
  if (spNum) spNum.textContent = kmh.toFixed(0);
  if (spLimit) spLimit.textContent = "GEAR " + gear;
}

if (carBtn) carBtn.addEventListener("click", () => pickVehicle("car"));
if (motoBtn) motoBtn.addEventListener("click", () => pickVehicle("motorcycle"));
if (playBtn) playBtn.addEventListener("click", () => {
  if (!vehicleLocked) {
    switchVehicle(selectedVehicle === "motorcycle");
    vehicleLocked = true;
  }
  started = true;
  document.body.classList.add("playing");
  if (menuEl) menuEl.style.display = "none";
  audio.start();
});
const mapBtn = document.getElementById("mapBtn");
if (mapBtn) mapBtn.addEventListener("click", () => { if (mapPanel) mapPanel.open(); else hud.textContent = "Map is loading..."; });

// Touch controls: hold the arrows to steer (slide your thumb to change side),
// hold GAS to go and BRAKE to slow down or reverse. This is the usual layout of mobile driving games.
if ("ontouchstart" in window || window.navigator.maxTouchPoints > 0) document.body.classList.add("has-touch");

const steerEl = document.getElementById("steer");
let steerPointer: number | null = null;
function applySteer(clientX: number) {
  if (!steerEl) return;
  const r = steerEl.getBoundingClientRect();
  const left = clientX < r.left + r.width / 2;
  keys["a"] = left;
  keys["d"] = !left;
  const btns = steerEl.querySelectorAll("button");
  btns[0]?.classList.toggle("pressed", left);
  btns[1]?.classList.toggle("pressed", !left);
}
function clearSteer() {
  steerPointer = null;
  keys["a"] = false;
  keys["d"] = false;
  steerEl?.querySelectorAll("button").forEach((b) => b.classList.remove("pressed"));
}
steerEl?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  steerPointer = e.pointerId;
  try { steerEl.setPointerCapture(e.pointerId); } catch {}
  applySteer(e.clientX);
});
steerEl?.addEventListener("pointermove", (e) => { if (e.pointerId === steerPointer) applySteer(e.clientX); });
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) steerEl?.addEventListener(type, clearSteer);

document.querySelectorAll<HTMLButtonElement>("#pedals button, #actions button").forEach((btn) => {
  const key = btn.getAttribute("data-key");
  if (!key) return;
  const press = (e: PointerEvent) => {
    e.preventDefault();
    btn.classList.add("pressed");
    try { btn.setPointerCapture(e.pointerId); } catch {}
    if (key === "f" || key === "h") window.dispatchEvent(new KeyboardEvent("keydown", { key }));
    else keys[key] = true;
  };
  const release = () => {
    btn.classList.remove("pressed");
    if (key !== "f" && key !== "h") keys[key] = false;
  };
  btn.addEventListener("pointerdown", press);
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("lostpointercapture", release);
});

if ("serviceWorker" in window.navigator) { window.navigator.serviceWorker.register("/sw.js").catch(() => {}); }
renderer.setAnimationLoop(animate);
