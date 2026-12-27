import fs from "node:fs";

async function main() {
  const q = `[out:json][timeout:60];
(
  way["natural"="water"](27.70,85.25,27.74,85.32);
  relation["natural"="water"](27.70,85.25,27.74,85.32);
  way["waterway"](27.70,85.25,27.74,85.32);
);
out geom;`;
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "sitapaila/1.0" },
    body: "data=" + encodeURIComponent(q),
  });
  if (!res.ok) throw new Error("Overpass failed: " + res.status);
  const data = await res.json();
  fs.mkdirSync("data/osm", { recursive: true });
  fs.writeFileSync("data/osm/water_raw.json", JSON.stringify(data));
  console.log("saved", data.elements?.length ?? 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
