// Save the USGS topo map (public domain) around a hunting spot so the map works with no signal.
// Tiles go into the Cache API; the service worker serves them when the network is unavailable.
import { load, save } from './storage';

export const TOPO_URL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}';
export const TILE_CACHE = 'huntcoach-tiles-v1';

export function tileXY(lat: number, lon: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return [x, y];
}

/** Tile URLs covering `radiusM` around a point at zooms 12–16 (USGS topo's most detailed level is 16). */
export function topoTilesAround(lat: number, lon: number, radiusM = 1600, zooms = [12, 13, 14, 15, 16]): string[] {
  const dLat = radiusM / 110540;
  const dLon = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  const urls: string[] = [];
  for (const z of zooms) {
    const [x0, y0] = tileXY(lat + dLat, lon - dLon, z);
    const [x1, y1] = tileXY(lat - dLat, lon + dLon, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) urls.push(TOPO_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)));
  }
  return urls;
}

export interface SavedArea {
  tiles: number;
  at: number;
}

const key = (lat: number, lon: number) => `offline-topo:${lat.toFixed(3)},${lon.toFixed(3)}`;
export const savedArea = (lat: number, lon: number) => load<SavedArea | null>(key(lat, lon), null);

/** Download and keep the topo tiles around a spot. Reports progress; returns how many were saved. */
export async function saveTopoArea(lat: number, lon: number, onProgress: (done: number, total: number) => void): Promise<number> {
  if (!('caches' in window)) throw new Error("This browser can't save maps for offline use.");
  const urls = topoTilesAround(lat, lon);
  const cache = await caches.open(TILE_CACHE);
  let done = 0;
  let saved = 0;
  // A few at a time, to be gentle on the server and a weak signal.
  const queue = [...urls];
  const worker = async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      try {
        if (!(await cache.match(u))) {
          const res = await fetch(u, { mode: 'no-cors' });
          // Opaque (no-cors) responses report status 0; anything else must be OK.
          if (res.type !== 'opaque' && !res.ok) throw new Error(String(res.status));
          await cache.put(u, res);
        }
        saved++;
      } catch {
        /* skip a tile that fails */
      }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  if (saved > 0) save(key(lat, lon), { tiles: saved, at: Date.now() });
  return saved;
}
