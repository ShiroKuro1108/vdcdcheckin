export interface GeoCoordinates {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle distance in meters between two GPS coordinates using Haversine formula.
 */
export function haversineDistanceMeters(
  from: GeoCoordinates,
  to: GeoCoordinates,
): number {
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 100) / 100;
}

export function isWithinGeofence(
  point: GeoCoordinates,
  center: GeoCoordinates,
  radiusMeters: number,
): { within: boolean; distanceMeters: number } {
  const distanceMeters = haversineDistanceMeters(point, center);
  return {
    within: distanceMeters <= radiusMeters,
    distanceMeters,
  };
}

/**
 * Computes average travel speed (m/s) between two GPS points for anti-spoofing checks.
 */
export function calculateTravelSpeedMps(
  from: GeoCoordinates,
  to: GeoCoordinates,
  elapsedSeconds: number,
): number {
  if (elapsedSeconds <= 0) {
    return Number.POSITIVE_INFINITY;
  }
  return haversineDistanceMeters(from, to) / elapsedSeconds;
}
