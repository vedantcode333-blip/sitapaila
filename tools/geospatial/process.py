import json, os, math
import numpy as np
from PIL import Image
import pyproj

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "apps", "client", "public", "data")
os.makedirs(OUT, exist_ok=True)

BBOX = (27.70, 85.25, 27.74, 85.32)  # minLat,minLon,maxLat,maxLon
minLat,minLon,maxLat,maxLon = BBOX
ORIGIN_LAT = 27.72
ORIGIN_LON = 85.285

# Coordinate transform: WGS84 -> UTM zone 45N, then subtract origin UTM.
transformer = pyproj.Transformer.from_crs("EPSG:4326", "EPSG:32645", always_xy=True)
ox, oy = transformer.transform(ORIGIN_LON, ORIGIN_LAT)

def to_local(lat, lon):
    x, y = transformer.transform(lon, lat)
    return float(x - ox), float(y - oy)  # x=east, y=north

# ---- DEM ----
meta = json.load(open(os.path.join(DATA, "dem", "meta.json")))
cropped = Image.open(os.path.join(DATA, "dem", "cropped.png")).convert("RGB")
arr = np.array(cropped, dtype=np.float64)
R = arr[:,:,0]; G = arr[:,:,1]; B = arr[:,:,2]
elev = (R + G/256.0 + B/65536.0) * 256.0 - 32768.0

# resample to target grid
TARGET_W = 512
aspect = cropped.width / cropped.height
TARGET_H = int(round(TARGET_W / aspect))
img = Image.fromarray(elev.astype(np.float32), mode="F")
img_r = img.resize((TARGET_W, TARGET_H), Image.BILINEAR)
heights = np.array(img_r, dtype=np.float32)

# world bounds from bbox corners in local coords
corners = [(minLat,minLon),(minLat,maxLon),(maxLat,minLon),(maxLat,maxLon)]
xs = []; zs = []
for lat,lon in corners:
    x,z = to_local(lat,lon)
    xs.append(x); zs.append(z)
minX,maxX = min(xs),max(xs)
minZ,maxZ = min(zs),max(zs)

heights.tofile(os.path.join(OUT, "heightmap.bin"))
dem_meta = {
    "gridWidth": TARGET_W,
    "gridHeight": TARGET_H,
    "minX": minX, "maxX": maxX,
    "minZ": minZ, "maxZ": maxZ,
    "minElev": float(heights.min()),
    "maxElev": float(heights.max()),
    "originLat": ORIGIN_LAT,
    "originLon": ORIGIN_LON,
    "source": "AWS Terrain Tiles (Terrarium), zoom 13, derived from SRTM/Mapzen",
    "resolutionM": float((maxX-minX)/TARGET_W)
}
json.dump(dem_meta, open(os.path.join(OUT,"dem.json"),"w"), indent=2)
print("DEM", heights.shape, heights.min(), heights.max())

# ---- OSM ----
raw = json.load(open(os.path.join(DATA, "osm", "raw.json")))
elements = raw["elements"]

roads = []
buildings = []
vegetation = []
for el in elements:
    if el.get("type") != "way":
        continue
    geom = el.get("geometry")
    if not geom:
        continue
    tags = el.get("tags", {})
    coords = [(g["lat"], g["lon"]) for g in geom]
    local = [list(to_local(lat,lon)) for lat,lon in coords]
    if "highway" in tags:
        roads.append({
            "id": el["id"],
            "highway": tags.get("highway"),
            "name": tags.get("name"),
            "coords": [[round(p[0],1),round(p[1],1)] for p in local]
        })
    if tags.get("natural") in ("wood",) or tags.get("landuse") in ("forest", "meadow") or tags.get("natural") == "scrub":
        vegType = tags.get("natural") or tags.get("landuse")
        vegetation.append({
            "id": el["id"],
            "type": vegType,
            "coords": [[round(p[0], 1), round(p[1], 1)] for p in local],
        })
    if "building" in tags:
        # estimate height: levels if present else 3 floors (~3m each, min 6)
        levels = tags.get("building:levels")
        try:
            h = float(levels)*3.0 if levels else 9.0
        except Exception:
            h = 9.0
        if h < 4: h = 4.0
        buildings.append({
            "id": el["id"],
            "type": tags.get("building"),
            "height": round(h,1),
            "coords": [[round(p[0],1),round(p[1],1)] for p in local]
        })

json.dump({"roads": roads}, open(os.path.join(OUT,"roads.json"),"w"), separators=(",",":"))
json.dump({"buildings": buildings}, open(os.path.join(OUT,"buildings.json"),"w"), separators=(",",":"))
json.dump({"vegetation": vegetation}, open(os.path.join(OUT,"vegetation.json"),"w"), separators=(",",":"))
print("roads", len(roads), "buildings", len(buildings), "vegetation", len(vegetation))

# ---- Landmarks ----
landmarks = [
    {"name": "Swayambhunath (Monkey Temple)", "lat": 27.7149, "lon": 85.2904, "type": "temple"},  # Wikipedia/Google
    {"name": "Swayambhu Buddha Park", "lat": 27.7161, "lon": 85.2839, "type": "park"},  # Google Maps
    {"name": "Druk Amitabha Monastery (White Gumba)", "lat": 27.7257, "lon": 85.2612, "type": "monastery"},  # Wikipedia/Wikidata Seto Gumba
    {"name": "Padma Colony", "lat": 27.71696, "lon": 85.26544, "type": "colony"},  # Google Maps: Santosh Gupta Padma Colony Sitapaila
]
for lm in landmarks:
    x,z = to_local(lm["lat"], lm["lon"])
    lm["x"] = x; lm["z"] = z
    # sample elevation from heightmap
json.dump({"landmarks": landmarks}, open(os.path.join(OUT,"landmarks.json"),"w"), indent=2)
print("landmarks", len(landmarks))
