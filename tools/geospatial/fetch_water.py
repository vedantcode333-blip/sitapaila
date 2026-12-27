import urllib.request, json, os
os.makedirs("data/osm", exist_ok=True)
q = '''[out:json][timeout:60];
(
  way["natural"="water"](27.70,85.25,27.74,85.32);
  relation["natural"="water"](27.70,85.25,27.74,85.32);
  way["waterway"](27.70,85.25,27.74,85.32);
);
out geom;'''
req = urllib.request.Request("https://overpass-api.de/api/interpreter", data=q.encode(), method="POST", headers={"User-Agent":"sitapaila/1.0"})
with urllib.request.urlopen(req, timeout=120) as r:
    d = json.load(r)
json.dump(d, open("data/osm/water_raw.json","w"))
print("saved", len(d["elements"]))
