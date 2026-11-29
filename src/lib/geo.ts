const R = 6371000; // meters
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in meters. */
export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Initial compass bearing in degrees (0 = north) from point 1 to point 2. */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Smallest absolute difference between two compass angles (0..180). */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

export function formatDistance(m: number): string {
  const yards = m * 1.09361;
  return yards < 1000 ? `${Math.round(yards / 10) * 10} yd` : `${(m / 1609.34).toFixed(1)} mi`;
}

/**
 * Would a hunter at `stand` be scented by deer at `target` with wind blowing FROM windDeg?
 * Scent drifts toward windDeg + 180. If the target lies within ±60° of that drift, it's downwind.
 */
export function targetIsDownwind(stand: { lat: number; lon: number }, target: { lat: number; lon: number }, windDeg: number): boolean {
  const toTarget = bearingDeg(stand.lat, stand.lon, target.lat, target.lon);
  return angleDiff(toTarget, (windDeg + 180) % 360) < 60;
}

/** The point `meters` away from (lat, lon) along compass bearing `deg`. */
export function destination(lat: number, lon: number, deg: number, meters: number): [number, number] {
  const d = meters / R;
  const b = rad(deg);
  const p1 = rad(lat);
  const l1 = rad(lon);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [(p2 * 180) / Math.PI, ((((l2 * 180) / Math.PI + 540) % 360) - 180)];
}

/** A wedge (for drawing a scent cone): center point, then the arc from bearing−half to bearing+half. */
export function wedge(lat: number, lon: number, bearing: number, half: number, meters: number, steps = 12): [number, number][] {
  const pts: [number, number][] = [[lat, lon]];
  for (let i = 0; i <= steps; i++) pts.push(destination(lat, lon, bearing - half + (2 * half * i) / steps, meters));
  return pts;
}
