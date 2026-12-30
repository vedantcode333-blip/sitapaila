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
 * Tune an imported GLB vehicle model: keep its PBR textures, add environment
 * reflections, sharpen textures and make it cast and receive shadows.
 */
export function prepareVehicle(model: THREE.Object3D, _kind?: "car" | "bike") {
  model.traverse((o: any) => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.geometry) o.geometry.computeBoundingSphere();
    const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!mat) continue;
      const m = mat as THREE.MeshStandardMaterial;
      m.envMapIntensity = 0.9;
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
