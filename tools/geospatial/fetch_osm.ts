import fs from "node:fs";
import path from "node:path";

const BBOX = "27.70,85.25,27.74,85.32";
const query = `[out:json][timeout:180];
(
  way["highway"]( ${BBOX.replace(/,/g, ",")} );
  way["building"]( ${BBOX.replace(/,/g, ",")} );
  way["natural"]( ${BBOX.replace(/,/g, ",")} );
  way["landuse"]( ${BBOX.replace(/,/g, ",")} );
  relation["building"]( ${BBOX.replace(/,/g, ",")} );
);
out body geom;`;

async function main() {
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "sitapaila/1.0" },
    body: "data=" + encodeURIComponent(query),
  });
  if (!res.ok) throw new Error("Overpass failed: " + res.status);
  const data = await res.json();
  fs.mkdirSync("data/osm", { recursive: true });
  fs.writeFileSync("data/osm/raw.json", JSON.stringify(data));
  console.log("saved", data.elements?.length ?? 0, "elements");
}

main().catch((e) => { console.error(e); process.exit(1); });
