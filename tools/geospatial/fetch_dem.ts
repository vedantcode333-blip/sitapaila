import fs from "node:fs";
import proj4 from "proj4";
import { PNG } from "pngjs";

const W = 512, H = 330;
const ZOOM = 13;
const proj = "+proj=utm +zone=45 +datum=WGS84 +units=m +no_defs";
const toUtm = (lon: number, lat: number) => proj4("EPSG:4326", proj, [lon, lat]);
const origin = toUtm(85.285, 27.72);

function lon2tile(lon: number, z: number) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
function lat2tile(lat: number, z: number) { return Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * Math.pow(2, z)); }

async function fetchTile(x: number, y: number): Promise<PNG> {
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`;
  const res = await fetch(url, { headers: { "User-Agent": "sitapaila/1.0" } });
  if (!res.ok) throw new Error("tile fetch failed " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  return PNG.sync.read(buf);
}

function terrarium(r: number, g: number, b: number) { return (r * 256 + g + b / 256) - 32768; }

async function main() {
  const xMin = lon2tile(85.25, ZOOM), xMax = lon2tile(85.32, ZOOM);
  const yMin = lat2tile(27.74, ZOOM), yMax = lat2tile(27.70, ZOOM);
  const tiles = new Map<string, PNG>();
  for (let x = xMin; x <= xMax; x++) {
    for (let y = yMin; y <= yMax; y++) {
      tiles.set(`${x},${y}`, await fetchTile(x, y));
    }
  }
  const heights = new Float32Array(W * H);
  for (let iz = 0; iz < H; iz++) {
    for (let ix = 0; ix < W; ix++) {
      const lon = 85.25 + (85.32 - 85.25) * ix / (W - 1);
      const lat = 27.70 + (27.74 - 27.70) * iz / (H - 1);
      const tx = lon2tile(lon, ZOOM), ty = lat2tile(lat, ZOOM);
      const tile = tiles.get(`${tx},${ty}`);
      if (!tile) { heights[iz * W + ix] = 0; continue; }
      const n = Math.pow(2, ZOOM);
      const px = Math.floor((lon + 180) / 360 * n * 256) % 256;
      const py = Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n * 256) % 256;
      const idx = (py * tile.width + px) * 4;
      heights[iz * W + ix] = terrarium(tile.data[idx], tile.data[idx + 1], tile.data[idx + 2]);
    }
  }
  const minX = toUtm(85.25, 27.72)[0] - origin[0];
  const maxX = toUtm(85.32, 27.72)[0] - origin[0];
  const minZ = toUtm(85.285, 27.70)[1] - origin[1];
  const maxZ = toUtm(85.285, 27.74)[1] - origin[1];
  const meta = {
    gridWidth: W, gridHeight: H,
    minX, maxX, minZ, maxZ,
    minElev: (() => { let m = Infinity; for (const v of heights) if (v < m) m = v; return m; })(),
    maxElev: (() => { let m = -Infinity; for (const v of heights) if (v > m) m = v; return m; })(),
    originLat: 27.72, originLon: 85.285,
    source: "AWS Terrain Tiles (Terrarium)", resolutionM: (maxX - minX) / (W - 1),
  };
  fs.mkdirSync("apps/client/public/data", { recursive: true });
  fs.writeFileSync("apps/client/public/data/heightmap.bin", Buffer.from(heights.buffer));
  fs.writeFileSync("apps/client/public/data/dem.json", JSON.stringify(meta));
  console.log("dem done", meta.minElev, meta.maxElev);
}

main().catch((e) => { console.error(e); process.exit(1); });
