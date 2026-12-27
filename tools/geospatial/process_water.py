import json, os
import pyproj
from shapely.geometry import Polygon, mapping
transformer = pyproj.Transformer.from_crs("EPSG:4326", "EPSG:32645", always_xy=True)
ORIGIN_LAT, ORIGIN_LON = 27.72, 85.285
ox, oy = transformer.transform(ORIGIN_LON, ORIGIN_LAT)

def to_local(lon, lat):
    x, y = transformer.transform(lon, lat)
    return (x - ox, y - oy)

raw = json.load(open("data/osm/water_raw.json"))
polys = []
for el in raw["elements"]:
    geoms = []
    if el["type"] == "way" and "geometry" in el:
        geoms.append(el["geometry"])
    elif el["type"] == "relation":
        for m in el.get("members", []):
            if m.get("type") == "way" and "geometry" in m:
                if m.get("role") in ("outer", ""):
                    geoms.append(m["geometry"])
    for g in geoms:
        coords = [(p["lon"], p["lat"]) for p in g]
        if len(coords) < 3:
            continue
        local = [to_local(lon, lat) for lon, lat in coords]
        # round
        local = [(round(x, 1), round(y, 1)) for x, y in local]
        polys.append({"type": el.get("tags", {}).get("waterway") or el.get("tags", {}).get("natural") or "water", "coords": local})

os.makedirs("apps/client/public/data", exist_ok=True)
json.dump({"water": polys}, open("apps/client/public/data/water.json", "w"), separators=(",", ":"))
print("water polys", len(polys))
