import * as THREE from "three";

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
