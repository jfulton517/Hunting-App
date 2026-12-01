// Rut (deer) and gobbling (turkey) activity across the lower 48, by location and date.
// Each grid cell gets its state's (or region's) average peak from the same tables the forecast
// uses; the phase on any date follows from how far that date is from the peak.
import { rutForLocation } from './rut';
import { peakGobbleDayOfYear } from './season';
import { DAY } from './time';

export interface StateFeature {
  type: 'Feature';
  properties: { code: string; name: string };
  geometry: { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] };
}
export interface StatesGeo {
  type: 'FeatureCollection';
  features: StateFeature[];
}

export type Species = 'deer' | 'turkey';

export interface PhaseStyle {
  key: string;
  name: string;
  color: [number, number, number];
}

export const RUT_PHASES: PhaseStyle[] = [
  { key: 'prerut', name: 'Pre-rut', color: [214, 190, 74] },
  { key: 'seeking', name: 'Seeking & chasing', color: [240, 134, 40] },
  { key: 'peak', name: 'Peak breeding', color: [214, 52, 40] },
  { key: 'postrut', name: 'Post-rut', color: [140, 82, 160] },
  { key: 'secondrut', name: 'Second rut', color: [96, 120, 200] },
];
export const GOBBLE_PHASES: PhaseStyle[] = [
  { key: 'breakup', name: 'Flocks breaking up', color: [214, 190, 74] },
  { key: 'peakgobble', name: 'Peak gobbling', color: [214, 52, 40] },
  { key: 'nesting', name: 'Hens nesting', color: [140, 82, 160] },
];

/** Phase for a location whose average peak is day-of-year `peakDoy`, on `date`. */
export function phaseFor(species: Species, peakDoy: number, date: number): PhaseStyle | null {
  const d = new Date(date);
  const doy = Math.round((date - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY) + 1;
  let rel = doy - peakDoy;
  if (rel > 182) rel -= 365;
  if (rel < -182) rel += 365;
  const P = species === 'deer' ? RUT_PHASES : GOBBLE_PHASES;
  if (species === 'deer') {
    // Same offsets as the rut calendar on the forecast.
    if (rel >= -30 && rel <= -10) return P[0];
    if (rel >= -9 && rel <= -3) return P[1];
    if (rel >= -2 && rel <= 8) return P[2];
    if (rel >= 9 && rel <= 20) return P[3];
    if (rel >= 21 && rel <= 35) return P[4];
    return null;
  }
  if (rel >= -28 && rel < -10) return P[0];
  if (rel >= -10 && rel <= 10) return P[1];
  if (rel > 10 && rel <= 40) return P[2];
  return null;
}

export const mmddToDoy = (mmdd: string) => {
  const [m, d] = mmdd.split('-').map(Number);
  return Math.round((Date.UTC(2026, m - 1, d) - Date.UTC(2026, 0, 1)) / DAY) + 1;
};

// ---------------------------------------------------------------- point in state

function inRing(x: number, y: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inPolygon(x: number, y: number, poly: number[][][]): boolean {
  if (!inRing(x, y, poly[0])) return false;
  for (let h = 1; h < poly.length; h++) if (inRing(x, y, poly[h])) return false;
  return true;
}

interface Indexed {
  code: string;
  name: string;
  polys: number[][][][];
  bbox: [number, number, number, number];
}

export function indexStates(geo: StatesGeo): Indexed[] {
  return geo.features.map((f) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of polys)
      for (const [x, y] of p[0]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    return { code: f.properties.code, name: f.properties.name, polys, bbox: [minX, minY, maxX, maxY] };
  });
}

export function stateAt(index: Indexed[], lat: number, lon: number): { code: string; name: string } | null {
  for (const s of index) {
    const [a, b, c, d] = s.bbox;
    if (lon < a || lon > c || lat < b || lat > d) continue;
    if (s.polys.some((p) => inPolygon(lon, lat, p))) return { code: s.code, name: s.name };
  }
  return null;
}

// ---------------------------------------------------------------- grid (Web Mercator rows)

export const GRID_BOUNDS = { west: -125, east: -66.5, south: 24.4, north: 49.5 };
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latFromMercY = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;

export interface ActivityGrid {
  w: number;
  h: number;
  /** Average peak day-of-year per cell; 0 = outside the lower 48 */
  peak: Uint16Array;
}

/** Peak dates on a grid whose rows are evenly spaced in Web Mercator, so it lines up on the map. */
export function buildGrid(index: Indexed[], species: Species, w = 236, h = 150): ActivityGrid {
  const peak = new Uint16Array(w * h);
  const { west, east, south, north } = GRID_BOUNDS;
  const yTop = mercY(north);
  const yBot = mercY(south);
  for (let r = 0; r < h; r++) {
    const lat = latFromMercY(yTop + ((r + 0.5) / h) * (yBot - yTop));
    for (let c = 0; c < w; c++) {
      const lon = west + ((c + 0.5) / w) * (east - west);
      const st = stateAt(index, lat, lon);
      if (!st) continue;
      peak[r * w + c] = species === 'deer' ? mmddToDoy(rutForLocation(lat, lon, st.code).peak) : peakGobbleDayOfYear(lat);
    }
  }
  return { w, h, peak };
}

/** RGBA pixels for the grid on `date` (transparent where nothing is happening). */
export function paintGrid(grid: ActivityGrid, species: Species, date: number, alpha = 170): Uint8ClampedArray<ArrayBuffer> {
  const px = new Uint8ClampedArray(new ArrayBuffer(grid.w * grid.h * 4));
  const cache = new Map<number, PhaseStyle | null>();
  for (let i = 0; i < grid.peak.length; i++) {
    const p = grid.peak[i];
    if (!p) continue;
    let ph = cache.get(p);
    if (ph === undefined) {
      ph = phaseFor(species, p, date);
      cache.set(p, ph);
    }
    const o = i * 4;
    if (!ph) {
      // Inside the US but quiet: a faint wash so the country still reads.
      px[o] = 120;
      px[o + 1] = 120;
      px[o + 2] = 110;
      px[o + 3] = 40;
      continue;
    }
    px[o] = ph.color[0];
    px[o + 1] = ph.color[1];
    px[o + 2] = ph.color[2];
    px[o + 3] = alpha;
  }
  return px;
}

/** The slider range: the deer season (Oct–Feb) or spring turkey season (Mar–May) nearest `now`. */
export function seasonRange(species: Species, now: number): { start: number; end: number } {
  const d = new Date(now);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  if (species === 'deer') {
    const startYear = m >= 6 ? y : y - 1;
    return { start: Date.UTC(startYear, 9, 1, 12), end: Date.UTC(startYear + 1, 1, 28, 12) };
  }
  const yr = m >= 6 ? y + 1 : y;
  return { start: Date.UTC(yr, 2, 1, 12), end: Date.UTC(yr, 5, 15, 12) };
}
