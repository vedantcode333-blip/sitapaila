# Development Checklist

## Phase 1: Geospatial foundation
- [x] Define playable boundary (27.70-27.74 N, 85.25-85.32 E)
- [x] Download OSM data
- [x] Download DEM (AWS Terrain Tiles)
- [x] Coordinate transform (UTM 45N)
- [x] Generate terrain mesh
- [x] Import roads
- [x] Import building footprints
- [x] Place 4 landmarks at verified coordinates
- [x] Freely movable 3D camera (OrbitControls)
- [x] Basic drivable car (arcade physics on terrain)

## Phase 2: Environment
- [ ] Generate detailed buildings (footprint extrusion)
- [x] Add vegetation (instanced trees/shrubs from OSM forest/meadow)
- [ ] Road surfaces with markings
- [x] Model major landmarks (primitive glTF)
- [x] Basic day/night cycle

## Phase 3: Vehicle gameplay
- [x] Integrate Rapier.js
- [x] Basic car physics on terrain
- [x] Enter/exit vehicle (F)
- [ ] Motorcycle physics
- [ ] Car physics
- [ ] Motorcycle physics
- [ ] Vehicle models
- [ ] Enter/exit vehicles

## Phase 4: Multiplayer
- [x] Node.js server (apps/server, Socket.IO)
- [x] WebSockets player sync (basic)
- [ ] Server-side validation and rooms
- [x] SQLite persistence (player last position)

## Phase 5: UI
- [ ] Main menu
- [x] HUD speed
- [x] Minimap

## Phase 6: Optimization
- [ ] Chunk streaming
- [ ] LOD
- [ ] Asset compression
