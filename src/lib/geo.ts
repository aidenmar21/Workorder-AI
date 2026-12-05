export type GeoBuilding = {
  id: string;
  name: string;
  lat: number;
  lon: number;
};

const EARTH_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Meters between two WGS84 points. GPS confirms a building, not a room. */
export function haversineMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function nearestBuilding(
  lat: number,
  lon: number,
  buildings: GeoBuilding[],
): { building: GeoBuilding; meters: number } | null {
  let best: { building: GeoBuilding; meters: number } | null = null;
  for (const building of buildings) {
    if (!Number.isFinite(building.lat) || !Number.isFinite(building.lon)) continue;
    const meters = haversineMeters(lat, lon, building.lat, building.lon);
    if (!best || meters < best.meters) best = { building, meters };
  }
  return best;
}
