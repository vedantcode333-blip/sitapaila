import math, requests, os
from PIL import Image
import io

BBOX = (27.70, 85.25, 27.74, 85.32)  # minLat,minLon,maxLat,maxLon
minLat,minLon,maxLat,maxLon = BBOX
ZOOM = 13

def latlon_to_tile(lat, lon, z):
    n = 2**z
    x = int((lon + 180.0) / 360.0 * n)
    latr = math.radians(lat)
    y = int((1.0 - math.asinh(math.tan(latr)) / math.pi) / 2.0 * n)
    return x, y

# tile range with margin
xs = set(); ys = set()
for lat in [minLat, maxLat]:
    for lon in [minLon, maxLon]:
        x,y = latlon_to_tile(lat, lon, ZOOM)
        xs.add(x); ys.add(y)
# expand by 1
minx, maxx = min(xs)-1, max(xs)+1
miny, maxy = min(ys)-1, max(ys)+1
print("tiles x", minx, maxx, "y", miny, maxy)

os.makedirs("data/dem/tiles", exist_ok=True)
tiles = {}
for x in range(minx, maxx+1):
    for y in range(miny, maxy+1):
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{x}/{y}.png"
        path = f"data/dem/tiles/{ZOOM}_{x}_{y}.png"
        if not os.path.exists(path):
            print("downloading", url)
            r = requests.get(url, headers={"User-Agent":"sitapaila/0.1"}, timeout=60)
            if r.status_code != 200:
                print("MISSING", url, r.status_code); continue
            with open(path,"wb") as f: f.write(r.content)
        tiles[(x,y)] = Image.open(path).convert("RGB")
        print("ok", x,y, tiles[(x,y)].size)

# stitch
tile_size = 256
W = (maxx-minx+1)*tile_size
H = (maxy-miny+1)*tile_size
stitched = Image.new("RGB", (W,H))
for (x,y), im in tiles.items():
    stitched.paste(im, ((x-minx)*tile_size, (y-miny)*tile_size))

# crop to bbox using tile georef
def tile_bounds(x,y,z):
    n = 2**z
    lon_w = x/n*360.0 - 180.0
    lon_e = (x+1)/n*360.0 - 180.0
    lat_n = math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n))))
    lat_s = math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+1)/n))))
    return lon_w, lat_s, lon_e, lat_n

# pixel coords for bbox within stitched
# map lat/lon to pixel
def lon_to_px(lon):
    # global tile x
    n=2**ZOOM
    tx = (lon+180)/360*n
    return (tx-minx)*tile_size
def lat_to_px(lat):
    n=2**ZOOM
    latr=math.radians(lat)
    ty = (1 - math.asinh(math.tan(latr))/math.pi)/2*n
    return (ty-miny)*tile_size

left = lon_to_px(minLon); right = lon_to_px(maxLon)
top = lat_to_px(maxLat); bottom = lat_to_px(minLat)
print("crop", left, top, right, bottom)
cropped = stitched.crop((int(left), int(top), int(right), int(bottom)))
cropped.save("data/dem/cropped.png")
print("saved cropped", cropped.size)
# save metadata
import json
meta = {"zoom": ZOOM, "minx": minx, "miny": miny, "tile_size": tile_size, "bbox": [minLat,minLon,maxLat,maxLon], "cropped_size": list(cropped.size)}
with open("data/dem/meta.json","w") as f: json.dump(meta, f, indent=2)
