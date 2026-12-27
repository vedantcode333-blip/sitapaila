// Local coordinate helpers. Source data is already in local meters (UTM 45N minus origin).
// This module keeps the geographic origin documented.
export const ORIGIN_LAT = 27.72;
export const ORIGIN_LON = 85.285;

export function latLonToLocal(lat: number, lon: number): { x: number; z: number } {
  // Equirectangular approximation; used only for new points not in processed data.
  const R = 111320;
  const cosLat = Math.cos((ORIGIN_LAT * Math.PI) / 180);
  const x = (lon - ORIGIN_LON) * R * cosLat;
  const z = (lat - ORIGIN_LAT) * 110540;
  return { x, z };
}
