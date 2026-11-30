// Turkey scouting from map marks: where birds roost, where gobbles were heard (with the direction),
// strut zones and dusting/feeding areas. Two gobble bearings from different spots cross at the
// likely roost. Used by Top sits (turkey) and the live coach.
import type { Mark, Stand } from './data/types';
import { bearingDeg, destination, distanceM } from './geo';
import { DAY } from './time';

const YD = 1.09361;

/** Where two gobble bearings cross (the likely roost), if they do within ~1 mile. */
export function triangulate(gobbles: Mark[]): { lat: number; lon: number; from: [Mark, Mark] } | null {
  const g = gobbles.filter((m) => m.kind === 'gobble' && m.bearing != null).sort((a, b) => Date.parse(b.t) - Date.parse(a.t));
  for (let i = 0; i < g.length; i++)
    for (let j = i + 1; j < g.length; j++) {
      const a = g[i];
      const b = g[j];
      if (distanceM(a.lat, a.lon, b.lat, b.lon) < 40) continue; // same listening spot
      const p = intersect(a, b);
      if (p && distanceM(a.lat, a.lon, p[0], p[1]) < 1600 && distanceM(b.lat, b.lon, p[0], p[1]) < 1600) return { lat: p[0], lon: p[1], from: [a, b] };
    }
  return null;
}

/** Intersection of two bearing lines on a local flat projection (fine over a mile or so). */
function intersect(a: Mark, b: Mark): [number, number] | null {
  const k = Math.cos((a.lat * Math.PI) / 180);
  const toXY = (lat: number, lon: number) => [(lon - a.lon) * k * 111320, (lat - a.lat) * 110540];
  const [x1, y1] = [0, 0];
  const [x2, y2] = toXY(b.lat, b.lon);
  const d1 = [Math.sin((a.bearing! * Math.PI) / 180), Math.cos((a.bearing! * Math.PI) / 180)];
  const d2 = [Math.sin((b.bearing! * Math.PI) / 180), Math.cos((b.bearing! * Math.PI) / 180)];
  const den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 0.15) return null; // nearly parallel
  const t = ((x2 - x1) * d2[1] - (y2 - y1) * d2[0]) / den;
  const u = ((x2 - x1) * d1[1] - (y2 - y1) * d1[0]) / den;
  if (t <= 0 || u <= 0) return null; // crossing behind one of the listeners
  return [a.lat + (t * d1[1]) / 110540, a.lon + (t * d1[0]) / (k * 111320)];
}

export interface Roost {
  lat: number;
  lon: number;
  source: 'marked' | 'gobbles';
  t: number;
}

/** Known and triangulated roosts, newest first. */
export function roosts(marks: Mark[], now = Date.now()): Roost[] {
  const out: Roost[] = marks.filter((m) => m.kind === 'roost' && now - Date.parse(m.t) < 60 * DAY).map((m) => ({ lat: m.lat, lon: m.lon, source: 'marked' as const, t: Date.parse(m.t) }));
  const tri = triangulate(marks.filter((m) => now - Date.parse(m.t) < 7 * DAY));
  if (tri) out.push({ lat: tri.lat, lon: tri.lon, source: 'gobbles', t: Math.max(Date.parse(tri.from[0].t), Date.parse(tri.from[1].t)) });
  return out.sort((a, b) => b.t - a.t);
}

/** Nearest roost to a point: compass direction and yards, for the coach. */
export function nearestRoost(marks: Mark[], lat: number, lon: number, now = Date.now()): { dirDeg: number; yards: number; source: Roost['source'] } | null {
  const r = roosts(marks, now)
    .map((x) => ({ x, d: distanceM(lat, lon, x.lat, x.lon) }))
    .filter((o) => o.d < 1600)
    .sort((a, b) => a.d - b.d)[0];
  return r ? { dirDeg: bearingDeg(lat, lon, r.x.lat, r.x.lon), yards: Math.round(r.d * YD), source: r.x.source } : null;
}

/** How turkey marks near a setup change its rating for a time of day, with reasons. */
export function turkeySetupFactor(st: Pick<Stand, 'lat' | 'lon'>, marks: Mark[], window: 'am' | 'midday' | 'pm', now = Date.now()): { mult: number; reasons: string[] } {
  if (st.lat == null || st.lon == null) return { mult: 1, reasons: [] };
  const reasons: string[] = [];
  let mult = 1;
  const near = (kind: Mark['kind'], maxYd: number, days: number) =>
    marks.filter((m) => m.kind === kind && now - Date.parse(m.t) < days * DAY && distanceM(st.lat!, st.lon!, m.lat, m.lon) * YD <= maxYd);
  const roost = nearestRoost(marks, st.lat, st.lon, now);
  if (roost && window === 'am') {
    // Best fly-down setups are 100–250 yards from the roost: close, but not so close you bump him.
    if (roost.yards >= 80 && roost.yards <= 300) {
      mult *= 1.25;
      reasons.push(`${roost.yards} yards from a ${roost.source === 'gobbles' ? 'triangulated' : 'marked'} roost: right for a fly-down setup`);
    } else if (roost.yards < 80) {
      mult *= 0.9;
      reasons.push(`Only ${roost.yards} yards from the roost: risk of bumping birds on the walk in`);
    } else if (roost.yards <= 700) {
      mult *= 1.08;
      reasons.push(`Roost about ${roost.yards} yards away`);
    }
  }
  const strut = near('strut', 150, 30);
  if (strut.length) {
    mult *= window === 'am' ? 1.12 : 1.2;
    reasons.push(window === 'am' ? 'Strut zone close by: where he heads after fly-down' : 'Strut zone close by: toms return here late morning and midday');
  }
  const dust = near('dust', 150, 30);
  if (dust.length && window !== 'am') {
    mult *= 1.1;
    reasons.push('Dusting/feeding area nearby: afternoon loafing spot');
  }
  const gob = near('gobble', 500, 14);
  if (gob.length) {
    mult *= 1 + Math.min(0.15, 0.05 * gob.length);
    reasons.push(`${gob.length} gobble${gob.length === 1 ? '' : 's'} heard near here in the last 2 weeks`);
  }
  return { mult: Math.min(mult, 1.5), reasons };
}

/** Line for drawing a gobble bearing on the map (about 400 yards). */
export function gobbleLine(m: Mark): [[number, number], [number, number]] | null {
  if (m.bearing == null) return null;
  return [[m.lat, m.lon], destination(m.lat, m.lon, m.bearing, 370)];
}
