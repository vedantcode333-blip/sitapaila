# Testing Checklist

## Automated
- [x] `npm test` (coordinate tests) — PASS
- [x] `npm run build` (client typecheck + build) — PASS
- [ ] `npm run fetch:osm` / `fetch:dem` / `fetch:water` / `process:data` (not rerun)

## Manual (preview)
- [x] Game loads without errors
- [x] Car model shows (not a box)
- [x] Motorcycle model shows with rider (not a box)
- [x] Switch car/motorcycle with M key
- [x] Drive on flat terrain (no slipping)
- [x] Drive on slopes (no tunneling)
- [x] Camera follows vehicle
- [ ] Remote player shows bike + rider (not box) — not tested (needs 2 clients)
- [x] No "Santosh Gupta" in project

## Notes
- Results recorded below.

## Results
- 2026-12-27: npm test PASS, build PASS. Preview verified car/bike models, M switch, camera follow, no tunneling. Remote multiplayer not manually tested.
