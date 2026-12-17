// Simple drift model: a particle moves with the ocean current.
// distance = speed (m/s) x time. Direction = bearing the current flows TOWARDS.

const R = 6371; // Earth radius in km
const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;

export function normalizeLng(lng) {
  return ((lng + 540) % 360) - 180;
}

/**
 * Great-circle Haversine distance in km between two coordinates.
 */
export function distanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function movePoint(lat, lng, bearingDeg, distKm) {
  const b = toRad(bearingDeg);
  const dr = distKm / R;
  const φ1 = toRad(lat);
  const λ1 = toRad(lng);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(dr) + Math.cos(φ1) * Math.sin(dr) * Math.cos(b));
  const λ2 =
    λ1 + Math.atan2(Math.sin(b) * Math.sin(dr) * Math.cos(φ1), Math.cos(dr) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: toDeg(φ2), lng: normalizeLng(toDeg(λ2)) };
}

/**
 * Unwrap longitudes across the ±180° antimeridian so map polylines don't jump across the globe.
 */
function unwrapLng(prevLng, nextLng) {
  let delta = nextLng - prevLng;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return prevLng + delta;
}

/**
 * @param {object} p  { latitude, longitude, current_speed, current_direction }
 * @param {"forward"|"backward"} mode
 * @param {number} days
 */
export function predictDrift(p, mode = "forward", days = 30, speedOverride, dirOverride) {
  const safeDays = Math.max(1, Math.min(180, Math.round(Number(days) || 30)));
  const speed = Math.max(0, Number(speedOverride ?? p.current_speed ?? 0.3)); // m/s
  const dir = ((Number(dirOverride ?? p.current_direction ?? 0) % 360) + 360) % 360;
  const bearing = mode === "forward" ? dir : (dir + 180) % 360;
  const kmPerDay = speed * 86.4;

  const startLng = Number(p.longitude);
  const path = [{ day: 0, lat: Number(p.latitude), lng: startLng, wrappedLng: normalizeLng(startLng), confidence: 100 }];
  let cur = { lat: Number(p.latitude), lng: startLng };

  for (let d = 1; d <= safeDays; d++) {
    // Small daily wiggle models eddies and wind (deterministic so the path is stable)
    const wiggle = Math.sin(d * 1.3 + p.latitude) * 8;
    const next = movePoint(cur.lat, cur.lng, bearing + wiggle, kmPerDay);
    const continuousLng = unwrapLng(cur.lng, next.lng);
    cur = { lat: next.lat, lng: continuousLng };
    path.push({
      day: d,
      lat: cur.lat,
      lng: cur.lng,
      wrappedLng: normalizeLng(cur.lng),
      confidence: Math.max(25, Math.round(100 - d * 1.6)),
    });
  }

  const last = path[path.length - 1];
  return {
    mode,
    days: safeDays,
    speed,
    direction: dir,
    path,
    totalKm: Math.round(kmPerDay * safeDays),
    endpoint: last,
    confidence: last.confidence,
  };
}

export function compass(deg) {
  const normalized = ((Number(deg) % 360) + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(normalized / 45) % 8];
}
