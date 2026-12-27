import requests, json, time

BBOX = (27.70, 85.25, 27.74, 85.32)  # minLat,minLon,maxLat,maxLon
minLat,minLon,maxLat,maxLon = BBOX
overpass = "https://overpass-api.de/api/interpreter"
query = f"""
[out:json][timeout:180];
(
  way["highway"]({minLat},{minLon},{maxLat},{maxLon});
  way["building"]({minLat},{minLon},{maxLat},{maxLon});
  way["natural"="wood"]({minLat},{minLon},{maxLat},{maxLon});
  way["landuse"]({minLat},{minLon},{maxLat},{maxLon});
);
out body geom;
"""
print("querying...")
r = requests.post(overpass, data={"data": query}, headers={"User-Agent":"sitapaila-open-world/0.1"}, timeout=300)
print(r.status_code, len(r.content))
r.raise_for_status()
data = r.json()
print("elements:", len(data.get("elements", [])))
with open("data/osm/raw.json","w") as f:
    json.dump(data, f)
