/** A WGS84 coordinate in decimal degrees. */
export interface LatLng {
  readonly lat: number;
  readonly lng: number;
}

// Same radius as v1 (classifier/location.py) so distances stay comparable in golden diffs.
const EARTH_RADIUS_M = 6_371_000;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Great-circle distance in meters (haversine). Used for straight-line and waypoint-path distances. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Parses Google Timeline's coordinate string, e.g. "12.3456789°, -45.6789012°" (rule SRC-02).
 * Returns null unless the text holds two finite numbers within WGS84 bounds.
 */
export function parseTimelineLatLng(text: string): LatLng | null {
  const match = /^\s*(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)°?\s*$/.exec(text);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}
