import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";

/** Last pass: a light vignette and fine film grain that hide banding in sky and road. */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    vignette: { value: 0.24 },
    grain: { value: 0.018 },
  },
  vertexShader: `varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `uniform sampler2D tDiffuse;
    uniform float time;
    uniform float vignette;
    uniform float grain;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = vUv - 0.5;
      float d = length(q * vec2(1.0, 0.9)) * 1.45;
      c.rgb *= 1.0 - vignette * smoothstep(0.55, 1.15, d);
      float g = hash(vUv * vec2(1920.0, 1080.0) + fract(time) * 61.0) - 0.5;
      c.rgb += g * grain;
      gl_FragColor = vec4(c.rgb, 1.0);
    }`,
};

export interface PostChain {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  setSize(width: number, height: number): void;
  /** Change the render resolution (adaptive quality). Keeps the CSS size. */
  setPixelRatio(ratio: number): void;
  /** Turn screen-space ambient occlusion on or off (desktop only). */
  setGtaoEnabled(on: boolean): void;
  render(): void;
}

/**
 * Render chain: scene -> bloom -> tone mapping and sRGB -> vignette and grain -> edge smoothing.
 * The scene renders into a wide-range (HDR) buffer so bright sky, sun and lamps glow
 * correctly. Edge smoothing uses one SMAA pass (cheaper than 4x MSAA on a float buffer).
 */
export function createPostChain(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  mobile: boolean,
): PostChain {
  const css = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(Math.round(css.x * renderer.getPixelRatio()), Math.round(css.y * renderer.getPixelRatio()), {
    type: THREE.HalfFloatType,
    samples: 0,
  });
  const composer = new EffectComposer(renderer, target);
  // the composer keeps its own size in CSS pixels; start it at the real window size
  // so passes are not sized twice (that made passes run at a much larger resolution)
  composer.setSize(css.x, css.y);
  composer.addPass(new RenderPass(scene, camera));

  // ambient occlusion: darkens corners, wall bases and under the car. Desktop only,
  // and at half resolution with fewer samples: it was the most expensive pass.
  let gtao: GTAOPass | null = null;
  if (!mobile) {
    const halfW = Math.max(1, Math.round(css.x * 0.5));
    const halfH = Math.max(1, Math.round(css.y * 0.5));
    gtao = new GTAOPass(scene, camera, halfW, halfH);
    gtao.output = 0; // multiply the occlusion into the scene colour
    gtao.blendIntensity = 0.85;
    gtao.updateGtaoMaterial({
      radius: 1.0,
      distanceExponent: 1.5,
      thickness: 1.5,
      distanceFallOff: 1.0,
      scale: 1.0,
      samples: 8,
      screenSpaceRadius: false,
    });
    gtao.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
      radiusExponent: 1,
      rings: 2,
      samples: 8,
    });
    // the composer asks for the full buffer size; render the AO targets at half size
    const gtaoSetSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w: number, h: number) => gtaoSetSize(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
    composer.addPass(gtao);
  }

  // with real HDR values only true highlights pass the threshold and glow
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(css.x, css.y), 0.14, 0.55, 1.05);
  composer.addPass(bloomPass);

  // tone mapping and colour conversion happen once, here
  composer.addPass(new OutputPass());

  const finishPass = new ShaderPass(FinishShader);
  if (mobile) finishPass.uniforms.grain.value = 0;
  composer.addPass(finishPass);

  // edge smoothing works on the final colours, so it sits after tone mapping
  composer.addPass(new SMAAPass(css.x, css.y));

  return {
    composer,
    bloomPass,
    setSize(width: number, height: number) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
    },
    setPixelRatio(ratio: number) {
      composer.setPixelRatio(ratio);
    },
    setGtaoEnabled(on: boolean) {
      if (gtao) gtao.enabled = on;
    },
    render() {
      finishPass.uniforms.time.value = performance.now() * 0.001;
      composer.render();
    },
  };
}
