import fs from "node:fs";
import proj4 from "proj4";

const proj = "+proj=utm +zone=45 +datum=WGS84 +units=m +no_defs";
const toUtm = (lon: number, lat: number) => proj4("EPSG:4326", proj, [lon, lat]);
const origin = toUtm(85.285, 27.72);
const local = (lon: number, lat: number) => {
  const [x, y] = toUtm(lon, lat);
  return [Math.round((x - origin[0]) * 10) / 10, Math.round((y - origin[1]) * 10) / 10];
};

const raw = JSON.parse(fs.readFileSync("data/osm/raw.json", "utf8"));
const roads: any[] = [];
const buildings: any[] = [];
const vegetation: any[] = [];

for (const el of raw.elements ?? []) {
  if (el.type !== "way" || !el.geometry) continue;
  const tags = el.tags ?? {};
  const coords = el.geometry.map((p: any) => local(p.lon, p.lat));
  if (tags.highway) {
    roads.push({ id: el.id, highway: tags.highway, name: tags.name, coords });
  }
  if (tags.building) {
    const levels = parseInt(tags["building:levels"] || "3", 10);
    const height = isNaN(levels) ? 9 : levels * 3;
    buildings.push({ id: el.id, type: tags.building, height, coords });
  }
  if (tags.natural === "wood" || tags.landuse === "forest" || tags.landuse === "meadow" || tags.natural === "scrub") {
    vegetation.push({ id: el.id, type: tags.natural || tags.landuse, coords });
  }
}

// water
let water: any[] = [];
if (fs.existsSync("data/osm/water_raw.json")) {
  const wraw = JSON.parse(fs.readFileSync("data/osm/water_raw.json", "utf8"));
  for (const el of wraw.elements ?? []) {
    const geoms: any[] = [];
    if (el.type === "way" && el.geometry) geoms.push(el.geometry);
    if (el.type === "relation") for (const m of el.members ?? []) if (m.type === "way" && m.geometry && (m.role === "outer" || !m.role)) geoms.push(m.geometry);
    for (const g of geoms) {
      const coords = g.map((p: any) => local(p.lon, p.lat));
      if (coords.length < 3) continue;
      water.push({ type: el.tags?.waterway || el.tags?.natural || "water", coords });
    }
  }
}

const landmarks = [
  { name: "swayambhunath", type: "temple", lat: 27.7149, lon: 85.2904 },
  { name: "buddha_park", type: "park", lat: 27.71616, lon: 85.28428 }, // centre of OSM way 1158356596 (Amideva Buddha Park)
  { name: "white_gumba", type: "monastery", lat: 27.7257, lon: 85.2612 },
  { name: "padma_colony", type: "colony", lat: 27.71696, lon: 85.26544 },
].map((l) => {
  const [x, z] = local(l.lon, l.lat);
  return { name: l.name, type: l.type, x, z, lat: l.lat, lon: l.lon };
});

fs.mkdirSync("apps/client/public/data", { recursive: true });
fs.writeFileSync("apps/client/public/data/roads.json", JSON.stringify({ roads }));
fs.writeFileSync("apps/client/public/data/buildings.json", JSON.stringify({ buildings }));
fs.writeFileSync("apps/client/public/data/vegetation.json", JSON.stringify({ vegetation }));
fs.writeFileSync("apps/client/public/data/water.json", JSON.stringify({ water }));
fs.writeFileSync("apps/client/public/data/landmarks.json", JSON.stringify({ landmarks }));
console.log("roads", roads.length, "buildings", buildings.length, "vegetation", vegetation.length, "water", water.length, "landmarks", landmarks.length);
