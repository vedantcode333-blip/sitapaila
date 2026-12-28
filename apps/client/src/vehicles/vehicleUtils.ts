import * as THREE from "three";

/**
 * Tune the imported GLB materials so the vehicles react to the scene
 * environment map and cast consistent shadows.
 */
export function prepareVehicle(model: THREE.Object3D, kind: "car" | "bike") {
  model.traverse((o: any) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.geometry) o.geometry.computeBoundingSphere();
    const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!mat) continue;
      const m = mat as THREE.MeshStandardMaterial;
      m.envMapIntensity = 1.1;
      m.needsUpdate = true;
      if (kind === "car") {
        m.roughness = 0.38;
        m.metalness = 0.35;
        const map = (m as any).map as THREE.Texture | null;
        if (map) {
          map.anisotropy = 8;
          map.needsUpdate = true;
        }
        continue;
      }
      const name = (m.name || "").toLowerCase();
      if (name === "rubber") {
        m.roughness = 0.92; m.metalness = 0.0; m.color.set(0x151515);
      } else if (name === "alloy" || name === "steel") {
        m.roughness = 0.32; m.metalness = 0.88; m.color.set(name === "alloy" ? 0xb8bcc2 : 0x8d939a);
      } else if (name === "paint") {
        m.roughness = 0.25; m.metalness = 0.45; m.color.set(0xb3202a); m.envMapIntensity = 1.35;
      } else if (name === "glass") {
        m.transparent = true; m.opacity = 0.42; m.roughness = 0.06; m.metalness = 0.1; m.depthWrite = false;
      } else if (name === "trim") {
        m.roughness = 0.55; m.metalness = 0.25; m.color.set(0x24262a);
      } else if (name === "accent") {
        m.roughness = 0.42; m.metalness = 0.35;
      } else if (name === "white") {
        m.roughness = 0.35; m.metalness = 0.15; m.color.set(0xe9e9e6);
      }
      m.needsUpdate = true;
    }
  });
}

/** Position the imported human model so it sits on the motorcycle. */
export function seatRider(humanModel: THREE.Object3D) {
  humanModel.scale.setScalar(0.9);
  const hbox = new THREE.Box3().setFromObject(humanModel);
  const hcenter = hbox.getCenter(new THREE.Vector3());
  humanModel.position.sub(hcenter);
  humanModel.rotation.x = -Math.PI / 6;
  humanModel.position.y -= 0.3;
  humanModel.position.z -= 0.1;
  humanModel.traverse((o: any) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!mat) continue;
      (mat as THREE.MeshStandardMaterial).roughness = 0.8;
      (mat as THREE.MeshStandardMaterial).metalness = 0.0;
      (mat as THREE.MeshStandardMaterial).envMapIntensity = 0.8;
      mat.needsUpdate = true;
    }
  });
}
