import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Terrain } from "../terrain/terrain";
import { buildBuddhaPark, buildSwayambhuStupa } from "./sites";

export interface LandmarkData { name: string; type: string; x: number; z: number; lat: number; lon: number; }

// Models are scale-accurate (meters) glTF assets in /assets/landmarks.
// The two big sites are built from code in ./sites so they are always visible.
const MODEL_FILES: Record<string, string> = {
  monastery: "white_gumba.glb",
  colony: "padma_colony.glb",
};

export function buildLandmarks(list: LandmarkData[], terrain: Terrain, scene: THREE.Scene): void {
  const loader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const stone = texLoader.load("/assets/textures/stone.jpg");
  const brick = texLoader.load("/assets/textures/brick.jpg");
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  const texFor: Record<string, THREE.Texture> = { monastery: stone, colony: brick };
  for (const lm of list) {
    if (lm.type === "temple") {
      buildSwayambhuStupa(lm.x, lm.z, terrain, scene);
      continue;
    }
    if (lm.type === "park") {
      buildBuddhaPark(lm.x, lm.z, terrain, scene);
      continue;
    }
    const file = MODEL_FILES[lm.type];
    if (!file) continue;
    const y = terrain.heightAt(lm.x, lm.z);
    loader.load(
      `/assets/landmarks/${file}`,
      (gltf) => {
        const model = gltf.scene;
        model.position.set(lm.x, y, lm.z);
        model.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).castShadow = true;
            (o as THREE.Mesh).receiveShadow = true;
            const t = texFor[lm.type];
            if (t) (o as THREE.Mesh).material = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
          }
        });
        scene.add(model);
      },
      undefined,
      (err) => {
        console.error("Failed to load landmark model", file, err);
        const fallback = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), new THREE.MeshStandardMaterial({ color: 0x888888 }));
        fallback.position.set(lm.x, y + 2.5, lm.z);
        scene.add(fallback);
      }
    );
  }
}
