// Forecast and climate normals for any hunting place, each saved on the phone separately so
// switching or comparing places works offline and doesn't throw away the others' forecasts.
import { load, save } from './storage';
import { HOUR } from './time';
import { fetchForecast, fetchNormals, type Normals, type WeatherForecast } from './weather';

export const placeKey = (p: { lat: number; lon: number }) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;

interface CachedNormals {
  at: number;
  entries: [number, { highF: number; lowF: number }][];
}

const FRESH = HOUR;

export function cachedForecast(p: { lat: number; lon: number }): WeatherForecast | null {
  const key = placeKey(p);
  const hit = load<WeatherForecast | null>(`weather:${key}`, null);
  if (hit) return hit;
  // Older versions kept a single forecast under one key.
  const legacy = load<{ key: string; data: WeatherForecast } | null>('weather', null);
  return legacy?.key === key ? legacy.data : null;
}

export function cachedNormals(p: { lat: number; lon: number }): Normals | null {
  const hit = load<CachedNormals | null>(`normals:${placeKey(p)}`, null);
  return hit ? { byDayOfYear: new Map(hit.entries) } : null;
}

/** Forecast for a place: the saved copy if it's under an hour old (unless forced), else a fresh download. */
export async function forecastFor(p: { lat: number; lon: number }, opts: { force?: boolean; signal?: AbortSignal } = {}): Promise<WeatherForecast> {
  const cached = cachedForecast(p);
  if (cached && !opts.force && Date.now() - cached.fetchedAt < FRESH) return cached;
  const data = await fetchForecast(p.lat, p.lon, opts.signal);
  save(`weather:${placeKey(p)}`, data);
  return data;
}

export async function normalsFor(p: { lat: number; lon: number }, signal?: AbortSignal): Promise<Normals | null> {
  const hit = load<CachedNormals | null>(`normals:${placeKey(p)}`, null);
  if (hit && Date.now() - hit.at < 30 * 24 * HOUR) return { byDayOfYear: new Map(hit.entries) };
  const n = await fetchNormals(p.lat, p.lon, signal);
  if (n) save(`normals:${placeKey(p)}`, { at: Date.now(), entries: [...n.byDayOfYear.entries()] } satisfies CachedNormals);
  return n ?? (hit ? { byDayOfYear: new Map(hit.entries) } : null);
}
