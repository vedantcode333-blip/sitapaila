import assert from "node:assert/strict";
import fs from "node:fs";
import proj4 from "proj4";

const proj = "+proj=utm +zone=45 +datum=WGS84 +units=m +no_defs";
const toUtm = (lon, lat) => proj4("EPSG:4326", proj, [lon, lat]);
const origin = toUtm(85.285, 27.72);

const dem = JSON.parse(fs.readFileSync("apps/client/public/data/dem.json", "utf8"));
assert.equal(dem.gridWidth, 512);
assert.equal(dem.gridHeight, 330);

const landmarks = JSON.parse(fs.readFileSync("apps/client/public/data/landmarks.json", "utf8")).landmarks;
assert.equal(landmarks.length, 4);
const padma = landmarks.find((l) => l.name === "padma_colony");
assert.ok(padma);
assert.equal(padma.lat, 27.71696);
assert.equal(padma.lon, 85.26544);

const roads = JSON.parse(fs.readFileSync("apps/client/public/data/roads.json", "utf8")).roads;
assert.ok(roads.length > 0);

const buildings = JSON.parse(fs.readFileSync("apps/client/public/data/buildings.json", "utf8")).buildings;
assert.ok(buildings.length > 0);

const [x, z] = toUtm(85.285, 27.72);
assert.ok(Math.abs(x - origin[0]) < 1e-6);
assert.ok(Math.abs(z - origin[1]) < 1e-6);

console.log("all coordinate tests passed");
