# Sitapaila Open World

Browser-based 3D open-world driving game recreating Sitapaila, Kathmandu, Nepal.

## Run

```bash
npm install
npm run dev -w apps/client
```

Server (multiplayer):

```bash
npm run dev -w apps/server
```

Open http://localhost:3000.

## Data sources

- Roads and building footprints: OpenStreetMap via Overpass API (data/osm/raw.json).
- Elevation: AWS Terrain Tiles (Terrarium, zoom 13), derived from SRTM/Mapzen. See apps/client/public/data/dem.json.
- Coordinate system: WGS84 source; processed to local meters using UTM zone 45N (EPSG:32645), origin 27.72 N, 85.285 E.

## Geospatial processing

```bash
npm run fetch:osm
npm run fetch:dem
npm run fetch:water
npm run process:data
```

## Approximations

- Building heights estimated from OSM building:levels where present, otherwise 9 m.
- Landmark geometry is placeholder primitives positioned at verified coordinates.
- Preview environment cannot reach the local multiplayer server on port 3001.

## Landmark coordinates (verified)

- Swayambhunath (Monkey Temple): 27.7149, 85.2904
- Swayambhu Buddha Park (Amideva Buddha Park, OSM way 1158356596): 27.71616, 85.28428
- Druk Amitabha Monastery (White Gumba): 27.7257, 85.2612
- Padma Colony: 27.71696, 85.26544 (Google Maps: Padma Colony Sitapaila)
