import * as THREE from "three";

const loader = new THREE.TextureLoader();

export interface TextureOptions {
  /** Mark the image as colour data (sRGB). Leave off for normal and roughness maps. */
  srgb?: boolean;
  repeat?: number;
  anisotropy?: number;
}

/** Load one photo texture that tiles in both directions. */
export function loadTexture(url: string, options: TextureOptions = {}): THREE.Texture {
  const tex = loader.load(url);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (options.srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = options.anisotropy ?? 8;
  const repeat = options.repeat ?? 1;
  tex.repeat.set(repeat, repeat);
  return tex;
}

export interface PbrTextures {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

/**
 * Load a colour, normal and roughness map that share one name, for example
 * "road_asphalt" reads road_asphalt_diff.jpg, road_asphalt_nor.jpg and road_asphalt_rough.jpg.
 * Normal and roughness maps stay linear data.
 */
export function loadPbrTextures(name: string, options: TextureOptions = {}): PbrTextures {
  const base = `/assets/textures/${name}`;
  return {
    map: loadTexture(`${base}_diff.jpg`, { ...options, srgb: true }),
    normalMap: loadTexture(`${base}_nor.jpg`, options),
    roughnessMap: loadTexture(`${base}_rough.jpg`, options),
  };
}
