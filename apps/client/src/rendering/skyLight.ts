import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";

/**
 * Real sky light. A physical sky model draws the background, and a matching
 * prefiltered environment map gives metal, glass and paint true reflections.
 * The environment map is rebuilt now and then as the sun moves.
 */
export class SkyLighting {
  private sky: Sky;
  private envSky: Sky;
  private envScene: THREE.Scene;
  private pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private lastEnvDir = new THREE.Vector3(9, 9, 9);
  private envCooldown = 0;
  private fog: THREE.Fog;
  private fogDay = new THREE.Color(0xc9dae5);
  private fogDusk = new THREE.Color(0xe6b78a);
  private fogNight = new THREE.Color(0x0b1424);

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private mobile: boolean) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sky = this.makeSky(9000);
    scene.add(this.sky);

    // a small copy of the sky, used only to bake the reflection map
    this.envSky = this.makeSky(10);
    this.envScene = new THREE.Scene();
    this.envScene.add(this.envSky);

    this.fog = new THREE.Fog(this.fogDay.clone(), 300, 2400);
    scene.fog = this.fog;
  }

  private makeSky(scale: number): Sky {
    const sky = new Sky();
    sky.scale.setScalar(scale);
    sky.frustumCulled = false;
    const u = sky.material.uniforms;
    // dusty, hazy Kathmandu air: more haze and a slightly warmer, softer blue
    u.turbidity.value = 3.2;
    u.rayleigh.value = 1.8;
    u.mieCoefficient.value = 0.0035;
    u.mieDirectionalG.value = 0.8;
    return sky;
  }

  /** Call each frame with the sun direction (from the world toward the sun). */
  update(sunDir: THREE.Vector3, cameraPos: THREE.Vector3, daylight: number, dt: number): void {
    this.sky.position.copy(cameraPos);
    this.sky.material.uniforms.sunPosition.value.copy(sunDir);
    this.envSky.material.uniforms.sunPosition.value.copy(sunDir);

    // fog follows the sky: blue-grey by day, warm at sunrise and sunset, deep blue at night
    const day = THREE.MathUtils.smoothstep(daylight, 0.0, 0.35);
    const dusk = Math.max(0, 1 - daylight * 6) * day;
    this.fog.color.copy(this.fogNight).lerp(this.fogDay, day).lerp(this.fogDusk, dusk * 0.65);
    this.fog.near = 260 + 70 * Math.max(0, daylight);
    this.fog.far = 2400;

    // bake the sky into the reflection map only when the sun has moved a little
    this.envCooldown -= dt;
    if (this.envCooldown <= 0 && sunDir.dot(this.lastEnvDir) < 0.999) {
      this.lastEnvDir.copy(sunDir);
      this.envCooldown = this.mobile ? 15 : 5;
      const old = this.envTarget;
      this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      this.scene.environment = this.envTarget.texture;
      old?.dispose();
    }
  }

  dispose(): void {
    this.envTarget?.dispose();
    this.pmrem.dispose();
  }
}
