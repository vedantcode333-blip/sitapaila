# Sitapaila Open World

Browser-based 3D open-world driving game recreating Sitapaila, Kathmandu, Nepal.

## Run

```bash
npm install
npm run dev -w apps/client
```

Open http://localhost:3000.

## Data sources

- Roads and building footprints: OpenStreetMap via Overpass API (data/osm/raw.json).
- Elevation: AWS Terrain Tiles (Terrarium, zoom 13), derived from SRTM/Mapzen. See data/dem.
- Coordinate system: WGS84 source; processed to local meters using UTM zone 45N (EPSG:32645), origin 27.72 N, 85.285 E.

## Geospatial processing

```bash
python3 -m venv .venv
.venv/bin/pip install numpy Pillow requests pyproj shapely
.venv/bin/python tools/geospatial/fetch_osm.py
.venv/bin/python tools/geospatial/fetch_dem.py
.venv/bin/python tools/geospatial/process.py
```

## Approximations

- Building heights estimated from OSM building:levels where present, otherwise 9 m.
- Landmark geometry is placeholder primitives positioned at verified coordinates.
- Vegetation, detailed landmark models, Rapier physics, multiplayer, and SQLite persistence are not yet implemented.
- Druk Amitabha Monastery coordinate uses Wikipedia/OSM value 27.7257 N, 85.2612 E; Padma Colony coordinate is an approximation pending verification.

## Landmark coordinates (verified)

- Swayambhunath (Monkey Temple): 27.7149, 85.2904
- Swayambhu Buddha Park: 27.7161, 85.2839
- Druk Amitabha Monastery (White Gumba): 27.7257, 85.2612
- Padma Colony: 27.71696, 85.26544 (Google Maps: Santosh Gupta Padma Colony Sitapaila)
