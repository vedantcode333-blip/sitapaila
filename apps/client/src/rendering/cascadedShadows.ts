import * as THREE from "three";
import { CSM } from "three/examples/jsm/csm/CSM.js";

/**
 * Sun shadows with cascades. The shadow box splits into several parts from near
 * to far, so shadows stay sharp next to the car and still reach far buildings.
 * Mobile keeps one plain sun light without shadows, as before.
 */
export class CascadedShadows {
  private csm: CSM | null = null;
  private plain: THREE.DirectionalLight | null = null;
  private done = new WeakSet<THREE.Material>();
  private lastSync = 0;

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    mobile: boolean,
  ) {
    if (mobile) {
      const light = new THREE.DirectionalLight(0xfff4e0, 1.5);
      scene.add(light);
      scene.add(light.target);
      this.plain = light;
      return;
    }
    const csm = new CSM({
      camera,
      parent: scene,
      cascades: 3,
      maxFar: 260,
      mode: "practical",
      // 3 x 1024 costs about five times less than 4 x 2048 and still looks sharp near the car
      shadowMapSize: 1024,
      lightDirection: new THREE.Vector3(0.35, 0.75, 0.25).normalize().negate(),
      lightIntensity: 1.5,
      lightNear: 10,
      lightFar: 1200,
      lightMargin: 80,
      shadowBias: -0.0004,
    });
    // the last cascade fades out, so the shadow edge does not show a hard line
    csm.fade = true;
    for (const light of csm.lights) {
      light.color.set(0xfff4e0);
      light.shadow.normalBias = 0.05;
      light.shadow.radius = 2.0;
    }
    csm.updateFrustums();
    this.csm = csm;
  }

  /**
   * Register every lit material in the scene with the cascade shader.
   * New models (cars, landmarks) add materials later, so call this each frame;
   * finished materials are remembered and skipped.
   */
  syncMaterials(root: THREE.Object3D, force = false): void {
    if (!this.csm) return;
    // new models load rarely. Walking the whole scene every frame was costly, so check 4 times a second.
    const now = performance.now();
    if (!force && now - this.lastSync < 250) return;
    this.lastSync = now;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh as any).isMesh && !(mesh as any).isInstancedMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || this.done.has(m)) continue;
        this.done.add(m);
        this.register(m);
      }
    });
  }

  private register(mat: THREE.Material): void {
    const csm = this.csm;
    if (!csm) return;
    // only lit materials use the directional lights
    if (!(mat as any).isMeshStandardMaterial) return;

    const prevCompile = (mat as any).onBeforeCompile as ((shader: any, renderer: any) => void) | undefined;
    const prevKey = (mat as any).customProgramCacheKey
      ? ((mat as any).customProgramCacheKey as () => string).call(mat)
      : "";
    csm.setupMaterial(mat);
    const csmCompile = (mat as any).onBeforeCompile as (shader: any, renderer: any) => void;
    // keep our own shader changes (for example the building facades) and add the cascade code
    (mat as any).onBeforeCompile = function (shader: any, renderer: any) {
      if (prevCompile) prevCompile.call(this, shader, renderer);
      csmCompile.call(this, shader, renderer);
    };
    // two materials with different edits must not share one compiled program
    (mat as any).customProgramCacheKey = () => "csm:" + prevKey;
    mat.needsUpdate = true;
  }

  /** Call once a frame after the camera has moved. sunDir points from the ground to the sun. */
  update(sunDir: THREE.Vector3, focus: THREE.Vector3, intensity: number, color: THREE.ColorRepresentation = 0xfff4e0): void {
    if (this.csm) {
      this.csm.lightDirection.copy(sunDir).negate();
      for (const light of this.csm.lights) {
        light.color.set(color);
        light.intensity = intensity;
      }
      this.camera.updateMatrixWorld();
      this.csm.update();
    } else if (this.plain) {
      this.plain.color.set(color);
      this.plain.intensity = intensity;
      this.plain.position.set(
        focus.x + sunDir.x * 300,
        focus.y + sunDir.y * 300,
        focus.z + sunDir.z * 300,
      );
      this.plain.target.position.copy(focus);
      this.plain.target.updateMatrixWorld();
    }
  }

  /** Call after the camera projection changes (window resize). */
  updateFrustums(): void {
    this.csm?.updateFrustums();
  }
}
