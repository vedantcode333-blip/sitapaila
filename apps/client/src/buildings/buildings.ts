import * as THREE from "three";
import { Terrain } from "../terrain/terrain";
import { loadPbrTextures, PbrTextures } from "../rendering/textures";

export interface BuildingData { id: number; type: string; height: number; coords: [number, number][]; }

const CHUNK = 200;

type FacadeStyle = "plaster" | "brick" | "concrete";
type RoofStyle = "metal" | "concrete";

/** Deterministic pseudo random number in [0, 1) from a number. */
function rand(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Wall colours (multiplied with the photo wall texture).
const RESIDENTIAL_COLORS: [number, number, number][] = [
  [0.98, 0.94, 0.84], // cream
  [0.95, 0.95, 0.94], // white
  [0.96, 0.88, 0.68], // pale yellow
  [0.89, 0.73, 0.60], // peach
  [0.84, 0.63, 0.52], // terracotta
  [0.80, 0.85, 0.89], // pale blue
  [0.62, 0.72, 0.78], // blue-grey
  [0.91, 0.79, 0.81], // pink
  [0.82, 0.82, 0.78], // grey
  [0.96, 0.90, 0.79], // sand
];
const OTHER_COLORS: [number, number, number][] = [
  [0.95, 0.95, 0.94],
  [0.88, 0.89, 0.88],
  [0.82, 0.86, 0.90],
  [0.93, 0.89, 0.80],
  [0.80, 0.88, 0.85],
  [0.90, 0.84, 0.86],
];
const ROOF_COLORS: [number, number, number][] = [
  [0.62, 0.61, 0.58], // concrete
  [0.52, 0.52, 0.50], // dark concrete
  [0.70, 0.69, 0.66], // light concrete
  [0.58, 0.24, 0.18], // red metal sheet
  [0.32, 0.44, 0.56], // blue metal sheet
  [0.30, 0.44, 0.34], // green metal sheet
  [0.72, 0.75, 0.77], // galvanised sheet
];
const RESIDENTIAL_TYPES = new Set(["yes", "residential", "house", "apartments", "terrace", "detached", "bungalow", "hut", "barn", "shed"]);

/** Concrete/plaster roof texture for flat roofs. */
function createRoofTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#d6d6d6";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    const g = 180 + Math.random() * 60;
    ctx.fillStyle = `rgba(${g},${g},${g},0.35)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  // weather stains
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = 8 + Math.random() * 30;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(70,70,65,0.22)");
    grad.addColorStop(1, "rgba(70,70,65,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Add windows, doors, shop shutters, signboards, sills and air conditioners on top of
 * the photo wall. UV is in bay/floor cells (one unit = one window bay wide and one
 * floor tall), so every building gets a clean window grid regardless of its size.
 * The photo texture keeps its own repeat and normal/roughness maps.
 */
function patchFacadeShader(material: THREE.MeshStandardMaterial): void {
  material.customProgramCacheKey = () => "facade-v1";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aSeed;
        varying vec2 vFacadeUv;
        varying float vSeed;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vFacadeUv = uv;
        vSeed = aSeed;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vFacadeUv;
        varying float vSeed;
        float fHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float fBox(vec2 p, vec2 b, float aa) {
          vec2 d = abs(p) - b;
          float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
          return 1.0 - smoothstep(-aa, aa, sd);
        }
        void fWindow(inout vec3 col, inout float fGlass, inout float fFrame, inout float fCloth,
                     vec2 f, vec2 center, vec2 halfSize, float hs, float hs2, float aa) {
          vec2 p = f - center;
          vec3 frameCol = mix(vec3(0.075, 0.085, 0.095), vec3(0.56, 0.55, 0.51), step(0.86, hs2));
          float outer = fBox(p, halfSize + 0.035, aa);
          float inner = fBox(p, halfSize, aa);
          float frame = outer * (1.0 - inner);
          // glazing bars: one upright and one cross bar
          float bars = max(fBox(vec2(p.x, 0.0), vec2(0.014, halfSize.y), aa),
                           fBox(vec2(0.0, p.y + 0.01), vec2(halfSize.x, 0.012), aa)) * inner;
          // sill sticks out under the opening
          float sillY = center.y - halfSize.y - 0.055;
          float sill = fBox(vec2(p.x, f.y - sillY), vec2(halfSize.x + 0.07, 0.032), aa);
          // dark glass with a soft sky reflection that is brighter at the top
          float gx = p.x / halfSize.x;
          float gy = p.y / halfSize.y;
          float sheen = smoothstep(-1.0, 1.0, gy * 0.7 + gx * 0.35 + (hs - 0.5) * 0.9);
          vec3 glass = mix(vec3(0.02, 0.03, 0.04), vec3(0.24, 0.34, 0.43), sheen);
          // a curtain drawn to one side in some windows
          float side = step(0.5, hs);
          float strip = side > 0.5 ? smoothstep(0.02, 0.12, gx) : smoothstep(0.02, 0.12, -gx);
          float cloth = step(0.58, hs2) * strip * inner;
          float folds = 0.86 + 0.14 * sin(p.x * 100.0 + hs * 9.0);
          vec3 clothCol = mix(vec3(0.62, 0.52, 0.40), vec3(0.42, 0.50, 0.56), hs) * folds;
          glass = mix(glass, clothCol, cloth * 0.72);
          glass *= mix(0.62, 1.0, smoothstep(-1.0, 0.2, gy));
          col = mix(col, frameCol, frame);
          col = mix(col, glass, inner);
          col = mix(col, frameCol * 0.85, bars);
          col = mix(col, vec3(0.64, 0.63, 0.59), sill);
          // soft shade on the wall just under the sill
          float shade = fBox(vec2(p.x, f.y - (sillY - 0.07)), vec2(halfSize.x + 0.07, 0.03), aa) * (1.0 - outer);
          col *= 1.0 - shade * 0.26;
          fGlass = max(fGlass, inner * (1.0 - bars));
          fFrame = max(fFrame, max(frame, sill));
          fCloth = max(fCloth, cloth * (1.0 - bars));
          // air conditioner box under some windows
          if (hs2 > 0.84) {
            vec2 acP = f - vec2(0.70, center.y - halfSize.y - 0.15);
            float ac = fBox(acP, vec2(0.16, 0.085), aa);
            float vent = fBox(vec2(acP.x, acP.y + 0.045), vec2(0.13, 0.02), aa);
            vec3 acCol = mix(vec3(0.70, 0.71, 0.69), vec3(0.30, 0.31, 0.32), vent);
            col = mix(col, acCol, ac);
            fFrame = max(fFrame, ac);
          }
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float fGlass = 0.0;
        float fFrame = 0.0;
        float fCloth = 0.0;
        float fMetal = 0.0;
        if (vFacadeUv.y > -0.02) {
          vec2 fg = vFacadeUv;
          vec2 cell = floor(fg);
          vec2 f = fract(fg);
          float hs = fHash(cell + vec2(vSeed * 37.0, vSeed * 91.0));
          float hs2 = fHash(cell * 1.73 + vec2(vSeed * 5.3, 7.1));
          float aa = clamp(max(fwidth(fg.x), fwidth(fg.y)) * 1.1, 0.002, 0.35);
          vec3 col = diffuseColor.rgb;
          // floor edge line and a little grime at the base of each floor
          float edge = 1.0 - smoothstep(0.0, 0.04 + aa, min(f.y, 1.0 - f.y));
          col *= 1.0 - edge * 0.16;
          if (cell.y < 0.5) {
            if (hs < 0.62) {
              // shop with a roller shutter and a painted signboard
              vec2 halfO = vec2(0.42, 0.36);
              vec2 pp = f - vec2(0.5, 0.42);
              float outer = fBox(pp, halfO, aa);
              float inner = fBox(pp, halfO - vec2(0.03), aa);
              float frame = outer * (1.0 - inner);
              float slats = 0.82 + 0.18 * smoothstep(0.2, 0.65, fract((f.y - 0.06) * 20.0));
              vec3 shutter = mix(vec3(0.34, 0.39, 0.43), vec3(0.56, 0.58, 0.58), hs2) * slats;
              shutter *= 0.7 + 0.3 * smoothstep(0.06, 0.12, f.y);
              col = mix(col, vec3(0.06, 0.065, 0.07), outer);
              col = mix(col, shutter, inner);
              vec3 signCol = hs2 < 0.25 ? vec3(0.62, 0.12, 0.10)
                            : hs2 < 0.5 ? vec3(0.12, 0.30, 0.55)
                            : hs2 < 0.75 ? vec3(0.10, 0.42, 0.24)
                            : vec3(0.86, 0.83, 0.72);
              float letters = step(0.55, fract(f.x * 18.0 + hs * 2.0));
              signCol *= 0.72 + 0.28 * letters;
              float sign = fBox(f - vec2(0.5, 0.885), vec2(0.44, 0.065), aa);
              col = mix(col, vec3(0.10, 0.10, 0.10), fBox(f - vec2(0.5, 0.885), vec2(0.46, 0.08), aa));
              col = mix(col, signCol, sign);
              fFrame = max(fFrame, max(frame, sign));
              fMetal = max(fMetal, inner);
            } else if (hs < 0.80) {
              // door
              vec2 dP = f - vec2(0.5, 0.35);
              float outer = fBox(dP, vec2(0.16, 0.33), aa);
              float inner = fBox(dP, vec2(0.13, 0.30), aa);
              vec3 doorCol = mix(vec3(0.19, 0.27, 0.35), vec3(0.30, 0.20, 0.12), step(0.5, hs2));
              float panel = fBox(vec2(dP.x, dP.y - 0.08), vec2(0.09, 0.16), aa)
                          + fBox(vec2(dP.x, dP.y + 0.16), vec2(0.09, 0.08), aa);
              doorCol *= 0.8 + 0.2 * step(0.5, panel);
              col = mix(col, vec3(0.07, 0.075, 0.08), outer);
              col = mix(col, doorCol, inner);
              fFrame = max(fFrame, outer * (1.0 - inner) + inner * 0.6);
            } else {
              fWindow(col, fGlass, fFrame, fCloth, f, vec2(0.5, 0.56), vec2(0.22, 0.20), hs, hs2, aa);
            }
          } else {
            float narrow = step(0.92, hs2);
            vec2 halfSize = mix(vec2(0.24, 0.25), vec2(0.12, 0.13), narrow);
            fWindow(col, fGlass, fFrame, fCloth, f, vec2(0.5, 0.55), halfSize, hs, hs2, aa);
          }
          diffuseColor.rgb = col;
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.10, fGlass);
        roughnessFactor = mix(roughnessFactor, 0.78, fCloth);
        roughnessFactor = mix(roughnessFactor, 0.48, fFrame);
        roughnessFactor = mix(roughnessFactor, 0.38, fMetal);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.5, fMetal);`,
      );
  };
}

interface Chunk {
  positions: number[];
  normals: number[];
  colors: number[];
  uvs: number[];
  seeds: number[];
  indices: number[];
  vi: number;
  roofIndices: number[];
  roofVi: number;
  roofPositions: number[];
  roofNormals: number[];
  roofColors: number[];
  roofUvs: number[];
}

interface ChunkEntry extends Chunk { key: string; style: FacadeStyle; roofStyle: RoofStyle; }

export function buildBuildings(buildings: BuildingData[], terrain: Terrain): THREE.Group {
  const chunks = new Map<string, ChunkEntry>();
  const getChunk = (cx: number, cz: number, style: FacadeStyle, roofStyle: RoofStyle) => {
    const key = `${cx},${cz},${style},${roofStyle}`;
    let entry = chunks.get(key);
    if (!entry) {
      entry = {
        key, style, roofStyle,
        positions: [], normals: [], colors: [], uvs: [], seeds: [], indices: [], vi: 0,
        roofIndices: [], roofVi: 0, roofPositions: [], roofNormals: [], roofColors: [], roofUvs: [],
      };
      chunks.set(key, entry);
    }
    return { key, c: entry };
  };

  const BAY_W = 2.6; // metres per window bay
  const FLOOR_H = 3.0; // metres per storey

  buildings.forEach((b, index) => {
    const xs = b.coords.map((c) => c[0]);
    const zs = b.coords.map((c) => c[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs);
    const minz = Math.min(...zs), maxz = Math.max(...zs);
    const cx = (minx + maxx) / 2;
    const cz = (minz + maxz) / 2;
    const w = Math.max(2, maxx - minx);
    const d = Math.max(2, maxz - minz);
    const h = Math.max(3, b.height || 9);
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const z0 = cz - d / 2, z1 = cz + d / 2;
    // follow the terrain: roof sits above the highest corner, walls reach below the lowest corner
    const hCorners = [
      terrain.heightAt(x0, z0), terrain.heightAt(x1, z0),
      terrain.heightAt(x0, z1), terrain.heightAt(x1, z1),
    ];
    const floorY = Math.max(...hCorners) + 0.15;
    const baseY = Math.min(...hCorners) - 1.2;
    const topY = floorY + h;

    const seed = (b.id || index) + index * 0.37;
    const isResidential = RESIDENTIAL_TYPES.has(b.type);
    const palette = isResidential ? RESIDENTIAL_COLORS : OTHER_COLORS;
    const styleRand = rand(seed * 1.7);
    const style: FacadeStyle = isResidential
      ? (styleRand < 0.12 ? "concrete" : styleRand < 0.42 ? "brick" : "plaster")
      : (styleRand < 0.55 ? "concrete" : styleRand < 0.75 ? "brick" : "plaster");
    let col: [number, number, number];
    if (style === "brick") {
      const v = 0.84 + rand(seed * 2.3) * 0.24;
      col = [v, v * 0.97, v * 0.93];
    } else if (style === "concrete") {
      const v = 0.9 + rand(seed * 2.3) * 0.22;
      col = [v, v * 0.99, v * 0.97];
    } else {
      const c = palette[Math.floor(rand(seed * 3.1) * palette.length)];
      // the photo plaster is a little darker than the old flat texture, so lift the tint a bit
      const j = 1.05 + rand(seed * 4.7) * 0.16;
      col = [c[0] * j, c[1] * j, c[2] * j];
    }
    const wallSeed = rand(seed * 8.3);

    const corners = [
      [x0, baseY, z0], [x1, baseY, z0], [x1, baseY, z1], [x0, baseY, z1],
      [x0, topY, z0], [x1, topY, z0], [x1, topY, z1], [x0, topY, z1],
    ];
    // walls: each face is ordered as bottom-left, top-left, top-right, bottom-right
    // so the triangle winding matches the outward normal.
    const walls: { idx: number[]; normal: [number, number, number]; uw: number }[] = [
      { idx: [0, 4, 5, 1], normal: [0, 0, -1], uw: w }, // front (-z)
      { idx: [3, 2, 6, 7], normal: [0, 0, 1], uw: w },  // back (+z)
      { idx: [0, 3, 7, 4], normal: [-1, 0, 0], uw: d }, // left
      { idx: [1, 5, 6, 2], normal: [1, 0, 0], uw: d },  // right
    ];
    const metalRoof = h <= 9 && rand(seed * 5.9) < 0.45;
    const roofStyle: RoofStyle = metalRoof ? "metal" : "concrete";
    const ck = getChunk(Math.floor(cx / CHUNK), Math.floor(cz / CHUNK), style, roofStyle).c;
    const floors = Math.max(1, Math.round(h / FLOOR_H));
    const vBottom = (baseY - floorY) / FLOOR_H;
    const vTop = floors;
    for (const face of walls) {
      const i0 = ck.vi;
      const n = face.normal;
      const bays = Math.max(1, Math.round(face.uw / BAY_W));
      for (let k = 0; k < 4; k++) {
        const p = corners[face.idx[k]];
        ck.positions.push(p[0], p[1], p[2]);
        ck.normals.push(n[0], n[1], n[2]);
        ck.colors.push(col[0], col[1], col[2]);
        ck.seeds.push(wallSeed);
      }
      // uv in bay/floor cells: x = 0..bays, y = 0 at the ground floor
      ck.uvs.push(0, vBottom, 0, vTop, bays, vTop, bays, vBottom);
      ck.indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      ck.vi += 4;
    }
    // roof
    {
      const i0 = ck.roofVi;
      const roofCol = metalRoof
        ? ROOF_COLORS[3 + Math.floor(rand(seed * 6.3) * 4)]
        : ROOF_COLORS[Math.floor(rand(seed * 6.9) * 3)];
      const roof = [4, 7, 6, 5]; // (x0,z0), (x0,z1), (x1,z1), (x1,z0)
      const roofUv = [[0, 0], [0, d / 5], [w / 5, d / 5], [w / 5, 0]];
      for (let k = 0; k < 4; k++) {
        const p = corners[roof[k]];
        ck.roofPositions.push(p[0], p[1], p[2]);
        ck.roofNormals.push(0, 1, 0);
        ck.roofColors.push(roofCol[0], roofCol[1], roofCol[2]);
        ck.roofUvs.push(roofUv[k][0], roofUv[k][1]);
      }
      ck.roofIndices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      ck.roofVi += 4;
    }
  });

  const group = new THREE.Group();
  const makeFacadeMaterial = (name: string): THREE.MeshStandardMaterial => {
    const tex = loadPbrTextures(name, { anisotropy: 8 });
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.roughnessMap,
      vertexColors: true, roughness: 1.0, metalness: 0.0,
      normalScale: new THREE.Vector2(1.0, 1.0),
    });
    patchFacadeShader(mat);
    return mat;
  };
  const wallMats: Record<FacadeStyle, THREE.MeshStandardMaterial> = {
    plaster: makeFacadeMaterial("wall_plaster"),
    brick: makeFacadeMaterial("wall_brick"),
    concrete: makeFacadeMaterial("wall_concrete"),
  };
  const concreteRoofMat = new THREE.MeshStandardMaterial({ map: createRoofTexture(), vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const roofMetalTex = loadPbrTextures("roof_metal", { anisotropy: 8 });
  const metalRoofMat = new THREE.MeshStandardMaterial({
    map: roofMetalTex.map, normalMap: roofMetalTex.normalMap, roughnessMap: roofMetalTex.roughnessMap,
    vertexColors: true, roughness: 0.8, metalness: 0.35,
    normalScale: new THREE.Vector2(1.0, 1.0),
  });
  const roofMats: Record<RoofStyle, THREE.MeshStandardMaterial> = { concrete: concreteRoofMat, metal: metalRoofMat };
  for (const entry of chunks.values()) {
    const { key, style, roofStyle } = entry;
    const c = entry;
    const [cx, cz] = key.split(",").map(Number);
    const center = new THREE.Vector3(cx * CHUNK + CHUNK / 2, 0, cz * CHUNK + CHUNK / 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(c.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(c.normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(c.colors, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(c.uvs, 2));
    geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(c.seeds, 1));
    geo.setIndex(c.indices);
    const mesh = new THREE.Mesh(geo, wallMats[style]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.center = center;
    mesh.userData.chunkKey = key;
    group.add(mesh);
    if (c.roofIndices.length) {
      const rgeo = new THREE.BufferGeometry();
      rgeo.setAttribute("position", new THREE.Float32BufferAttribute(c.roofPositions, 3));
      rgeo.setAttribute("normal", new THREE.Float32BufferAttribute(c.roofNormals, 3));
      rgeo.setAttribute("color", new THREE.Float32BufferAttribute(c.roofColors, 3));
      rgeo.setAttribute("uv", new THREE.Float32BufferAttribute(c.roofUvs, 2));
      rgeo.setIndex(c.roofIndices);
      const rmesh = new THREE.Mesh(rgeo, roofMats[roofStyle]);
      rmesh.castShadow = true;
      rmesh.receiveShadow = true;
      rmesh.userData.center = center;
      rmesh.userData.chunkKey = key + ":roof";
      group.add(rmesh);
    }
  }
  return group;
}
