const EARTH_RADIUS_METERS = 6371000;
const MIN_GEOFENCE_RADIUS_M = 30;
const MAX_GEOFENCE_RADIUS_M = 5000;
const DEFAULT_GEOFENCE_RADIUS_M = 150;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function parseCoordinate(value, min, max) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function parseCoordinates(lat, lng) {
  const parsedLat = parseCoordinate(lat, -90, 90);
  const parsedLng = parseCoordinate(lng, -180, 180);
  if (parsedLat === null || parsedLng === null) {
    return { valid: false, lat: null, lng: null };
  }
  return { valid: true, lat: parsedLat, lng: parsedLng };
}

function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const p1 = parseCoordinates(lat1, lng1);
  const p2 = parseCoordinates(lat2, lng2);
  if (!p1.valid || !p2.valid) {
    return null;
  }

  const dLat = toRadians(p2.lat - p1.lat);
  const dLng = toRadians(p2.lng - p1.lng);
  const rLat1 = toRadians(p1.lat);
  const rLat2 = toRadians(p2.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

function normalizeRadiusMeters(rawRadius) {
  if (rawRadius === undefined || rawRadius === null || String(rawRadius).trim() === '') {
    return DEFAULT_GEOFENCE_RADIUS_M;
  }
  const num = Number(rawRadius);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < MIN_GEOFENCE_RADIUS_M || rounded > MAX_GEOFENCE_RADIUS_M) {
    return null;
  }
  return rounded;
}

function evaluateGeofence({ venueLat, venueLng, radiusMeters, userLat, userLng }) {
  const venue = parseCoordinates(venueLat, venueLng);
  const effectiveRadius = normalizeRadiusMeters(radiusMeters) || DEFAULT_GEOFENCE_RADIUS_M;

  if (!venue.valid) {
    return {
      ok: false,
      status: 400,
      code: 'GEOFENCE_NOT_CONFIGURED',
      radiusMeters: effectiveRadius,
      error: 'Event venue GPS coordinates are not configured. Please contact your Unit Leader.'
    };
  }

  const user = parseCoordinates(userLat, userLng);
  if (!user.valid) {
    return {
      ok: false,
      status: 400,
      code: 'GEOFENCE_LOCATION_REQUIRED',
      radiusMeters: effectiveRadius,
      error: 'Location access is required for this geo-fenced event. Allow GPS/Location permission and try again.'
    };
  }

  const rawDistance = calculateDistanceMeters(venue.lat, venue.lng, user.lat, user.lng);
  const distanceMeters = Math.round(rawDistance);

  if (distanceMeters > effectiveRadius) {
    return {
      ok: false,
      status: 403,
      code: 'GEOFENCE_OUT_OF_RANGE',
      distanceMeters,
      radiusMeters: effectiveRadius,
      error: `You are ${distanceMeters}m away from the event venue. You must be within ${effectiveRadius}m to check in.`
    };
  }

  return {
    ok: true,
    distanceMeters,
    radiusMeters: effectiveRadius,
    userLat: user.lat,
    userLng: user.lng
  };
}

module.exports = {
  MIN_GEOFENCE_RADIUS_M,
  MAX_GEOFENCE_RADIUS_M,
  DEFAULT_GEOFENCE_RADIUS_M,
  parseCoordinates,
  calculateDistanceMeters,
  normalizeRadiusMeters,
  evaluateGeofence
};
