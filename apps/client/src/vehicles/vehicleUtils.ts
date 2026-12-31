import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export const CAR_LENGTH = 4.55;

/** GLTF loader that can read Meshopt and Draco compressed vehicle models. */
export function setupVehicleLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const draco = new DRACOLoader();
  draco.setDecoderPath("/draco/");
  loader.setDRACOLoader(draco);
  return loader;
}

/**
 * Fit an imported car to a real car size (4.55 m long), nose to local -z,
 * and put the wheels on the ground at y = -groundOffset below the group origin.
 */
export function fitCarModel(model: THREE.Object3D, groundOffset: number): void {
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.setScalar(1);
  model.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(model);
  let size = box.getSize(new THREE.Vector3());
  // put the long side along z (forward/back)
  if (size.x > size.z) {
    model.rotation.y = Math.PI / 2;
    model.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(model);
    size = box.getSize(new THREE.Vector3());
  }
  model.scale.multiplyScalar(CAR_LENGTH / Math.max(0.001, size.z));
  model.updateMatrixWorld(true);
  // the nose is the end where the front wheels sit
  const fl = model.getObjectByName("wheel_fl");
  const rl = model.getObjectByName("wheel_rl");
  if (fl && rl) {
    const pf = new THREE.Vector3();
    const pr = new THREE.Vector3();
    fl.getWorldPosition(pf);
    rl.getWorldPosition(pr);
    // forward is local -z, so the front wheels must sit at a smaller z than the rear wheels
    // if the front wheels sit at a larger z, the nose points backwards and the model must turn around
    if (pf.z > pr.z) {
      model.rotation.y += Math.PI;
      model.updateMatrixWorld(true);
    }
  }
  box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y += -groundOffset - box.min.y;
  model.updateMatrixWorld(true);
}

/**
 * Tune one vehicle material. Car paint becomes glossy clearcoat paint, glass becomes
 * dark and smooth, chrome becomes a mirror and rubber becomes matte.
 */
function tuneVehicleMaterial(mat: THREE.Material, kind?: "car" | "bike"): THREE.Material {
  const m = mat as THREE.MeshStandardMaterial;
  if (kind === "car" && m.name === "Body_Color") {
    // clearcoat paint: a glossy clear layer over a metallic colour base, like a real car
    const paint = new THREE.MeshPhysicalMaterial({
      name: m.name,
      color: m.color.clone(),
      metalness: 0.5,
      roughness: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.45,
      side: m.side,
    });
    m.dispose();
    return paint;
  }
  if (kind === "car" && (m.name === "Glass_Gray" || m.name === "Projector_Glass")) {
    // dark glass reflects the sky but is not metal
    m.color.set(0x0d1319);
    m.roughness = 0.06;
    m.metalness = 0.0;
    m.envMapIntensity = 1.6;
    m.transparent = true;
    m.opacity = Math.min(m.opacity, 0.62);
  } else if (m.name === "Tires") {
    m.roughness = 0.92;
    m.metalness = 0.0;
    m.envMapIntensity = 0.35;
  } else if (m.name === "metal_chrome") {
    m.roughness = 0.08;
    m.metalness = 1.0;
    m.envMapIntensity = 1.35;
  } else {
    m.envMapIntensity = 0.9;
  }
  return m;
}

/**
 * Tune an imported GLB vehicle model: keep its PBR textures, add environment
 * reflections, upgrade the car paint, sharpen textures and make it cast and receive shadows.
 */
export function prepareVehicle(model: THREE.Object3D, kind?: "car" | "bike") {
  // materials can be shared by many meshes: convert each one only once
  const converted = new Map<THREE.Material, THREE.Material>();
  const convert = (mat: THREE.Material) => {
    let done = converted.get(mat);
    if (!done) {
      done = tuneVehicleMaterial(mat, kind);
      converted.set(mat, done);
    }
    return done;
  };
  model.traverse((o: any) => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.geometry) o.geometry.computeBoundingSphere();
    const isArray = Array.isArray(o.material);
    const mats: THREE.Material[] = isArray ? o.material : [o.material];
    const tuned = mats.map((mat) => (mat ? convert(mat) : mat));
    if (tuned.some((mat, i) => mat !== mats[i])) o.material = isArray ? tuned : tuned[0];
    for (const mat of tuned) {
      if (!mat) continue;
      const m = mat as THREE.MeshStandardMaterial;
      for (const key of ["map", "normalMap", "roughnessMap", "metalnessMap"] as const) {
        const t = (m as any)[key] as THREE.Texture | undefined;
        if (t) {
          t.anisotropy = 8;
          t.needsUpdate = true;
        }
      }
      m.needsUpdate = true;
    }
  });
}

let shadowTexture: THREE.CanvasTexture | null = null;

/** Soft dark oval texture that sits under a vehicle. */
function contactShadowTexture(): THREE.CanvasTexture {
  if (shadowTexture) return shadowTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, "rgba(0,0,0,0.9)");
  g.addColorStop(0.55, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  shadowTexture = new THREE.CanvasTexture(canvas);
  return shadowTexture;
}

/**
 * Soft blob shadow that grounds a vehicle on the road. The plane lies flat under the
 * vehicle (local y given by the caller, just above the road) and turns with it.
 */
export function createContactShadow(width: number, length: number, y: number, opacity = 0.6): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({
    map: contactShadowTexture(),
    color: 0x000000,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = 1;
  return mesh;
}
