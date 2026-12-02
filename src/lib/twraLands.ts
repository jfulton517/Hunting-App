// Tennessee public hunting land, straight from TWRA's own map ("TWRA Lands Open For Hunting",
// arcgis.com item 9553a543f59240e0b13623df16870e6f). TWRA hosts these layers on ArcGIS Online:
//   HuntingAllowed   lands open to hunting (WMAs, PHAs, state forests, refuges open to hunting…)
//   QuotaHuntsOnly   areas hunted by quota permit only
//   SafetyZoneAreas  NO HUNTING (offices, ranges, safety zones)
//   PrivateLands     private property inside WMAs: do not trespass
//   BearReserves     bear reserves
//   WMA_Entrances    entrances, with directions
// The statewide map is saved on the phone (so it works with no signal), and exact boundaries are
// fetched for the area on screen when zoomed in.
// ---------------------------------------------------------------- saved copy (IndexedDB: these
// are a few hundred KB, too big for localStorage)

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('huntcoach-twra', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('layers');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
async function load<T>(key: string, fallback: T): Promise<T> {
  try {
    const d = await db();
    return await new Promise<T>((resolve) => {
      const req = d.transaction('layers', 'readonly').objectStore('layers').get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? fallback);
      req.onerror = () => resolve(fallback);
    });
  } catch {
    return fallback;
  }
}
async function save(key: string, value: unknown): Promise<void> {
  try {
    const d = await db();
    d.transaction('layers', 'readwrite').objectStore('layers').put(value, key);
  } catch {
    /* storage blocked: it'll just download again next time */
  }
}

export const TWRA_SERVICE = 'https://services3.arcgis.com/PWXNAH2YKmZY7lBq/arcgis/rest/services';
export const TWRA_MAP_URL = 'https://experience.arcgis.com/experience/9553a543f59240e0b13623df16870e6f';
export const TWRA_LICENSE_URL = 'https://gooutdoorstennessee.com/';
export const TWRA_CREDIT = 'Hunting lands: TWRA';

/** Rough Tennessee bounds (west, south, east, north). */
export const TN_BOUNDS = { west: -90.32, south: 34.98, east: -81.64, north: 36.68 };
export const inTnBounds = (lat: number, lon: number) => lat >= TN_BOUNDS.south && lat <= TN_BOUNDS.north && lon >= TN_BOUNDS.west && lon <= TN_BOUNDS.east;

export type TwraKind = 'hunt' | 'quota' | 'safety' | 'private' | 'bear';

export const TWRA_LAYERS: Record<TwraKind, { service: string; fields: string; label: string; color: string }> = {
  hunt: { service: 'HuntingAllowed', fields: 'OBJECTID,NAME,MANAGEMENT,ACRES,REGION,Other,Label,Category,WMALink,WMALink2,ERegLink', label: 'Open to hunting (TWRA)', color: '#34c759' },
  quota: { service: 'QuotaHuntsOnly', fields: 'OBJECTID,NAME,MANAGEMENT,ACRES,REGION,Other,Label,Category,WMALink,WMALink2,ERegLink', label: 'Quota hunts only', color: '#d63cf0' },
  private: { service: 'PrivateLands', fields: 'OBJECTID,NAME,ACRES,Other,Label,Category', label: 'Private property: do not trespass', color: '#9a9a9a' },
  safety: { service: 'SafetyZoneAreas', fields: 'OBJECTID,NAME,Other,Label,Category', label: 'Safety zone: no hunting', color: '#ff3b30' },
  bear: { service: 'BearReserves', fields: 'OBJECTID,NAME,ACRES', label: 'Bear reserve', color: '#b07a3c' },
};

type Ring = number[][];
export interface TwraFeature {
  type: 'Feature';
  id?: number;
  properties: Record<string, string | number | null>;
  geometry: { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] } | { type: 'Point'; coordinates: number[] } | null;
}
export interface TwraCollection {
  type: 'FeatureCollection';
  features: TwraFeature[];
}

// ---------------------------------------------------------------- fetching

const query = (service: string, params: Record<string, string>) =>
  `${TWRA_SERVICE}/${service}/FeatureServer/0/query?${new URLSearchParams({ where: '1=1', outSR: '4326', resultRecordCount: '2000', f: 'geojson', ...params })}`;

async function getJson(url: string, signal?: AbortSignal): Promise<TwraCollection> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`TWRA map ${res.status}`);
  const data = (await res.json()) as TwraCollection & { error?: unknown };
  if (data.error || !Array.isArray(data.features)) throw new Error('TWRA map unavailable');
  return data;
}

const CACHE_KEY = (k: TwraKind) => `twra:${k}:v1`;
const CACHE_DAYS = 7;

/** Statewide map for one layer, simplified (~135 m) for the overview. Saved on the phone for a week. */
export async function statewide(kind: TwraKind, signal?: AbortSignal): Promise<TwraCollection> {
  const cached = await load<{ at: number; data: TwraCollection } | null>(CACHE_KEY(kind), null);
  const fresh = cached && Date.now() - cached.at < CACHE_DAYS * 86400e3;
  if (fresh) return cached!.data;
  try {
    const data = await getJson(query(TWRA_LAYERS[kind].service, { outFields: TWRA_LAYERS[kind].fields, maxAllowableOffset: '0.0015', geometryPrecision: '4' }), signal);
    void save(CACHE_KEY(kind), { at: Date.now(), data });
    return data;
  } catch (e) {
    // No signal: an older saved copy beats nothing.
    if (cached) return cached.data;
    throw e;
  }
}

/** Exact boundaries for the area on screen (used when zoomed in). */
export async function detailed(kind: TwraKind, bbox: [number, number, number, number], degPerPixel: number, signal?: AbortSignal): Promise<TwraCollection> {
  return getJson(
    query(TWRA_LAYERS[kind].service, {
      outFields: TWRA_LAYERS[kind].fields,
      geometry: bbox.join(','),
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      maxAllowableOffset: String(Math.max(0.000005, degPerPixel / 2)),
      geometryPrecision: '6',
    }),
    signal,
  );
}

export async function entrances(signal?: AbortSignal): Promise<TwraCollection> {
  const cached = await load<{ at: number; data: TwraCollection } | null>('twra:entrances:v1', null);
  if (cached && Date.now() - cached.at < CACHE_DAYS * 86400e3) return cached.data;
  try {
    const data = await getJson(`${TWRA_SERVICE}/WMA_Entrances/FeatureServer/0/query?${new URLSearchParams({ where: '1=1', outFields: 'OBJECTID,WMA,Entrance_R,lat_long,Hunt', outSR: '4326', resultRecordCount: '2000', f: 'geojson' })}`, signal);
    void save('twra:entrances:v1', { at: Date.now(), data });
    return data;
  } catch (e) {
    if (cached) return cached.data;
    throw e;
  }
}

// ---------------------------------------------------------------- what's at a point

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inPolygon(x: number, y: number, poly: Ring[]): boolean {
  if (!poly.length || !inRing(x, y, poly[0])) return false;
  for (let h = 1; h < poly.length; h++) if (inRing(x, y, poly[h])) return false;
  return true;
}
export function containsPoint(f: TwraFeature, lat: number, lon: number): boolean {
  const g = f.geometry;
  if (!g) return false;
  if (g.type === 'Polygon') return inPolygon(lon, lat, g.coordinates);
  if (g.type === 'MultiPolygon') return g.coordinates.some((p) => inPolygon(lon, lat, p));
  return false;
}

export interface TwraUnit {
  kind: TwraKind;
  name: string;
  type: string;
  manager: string;
  acres: number | null;
  region: number | null;
  /** TWRA's page for this area (regulations, maps, contacts) */
  link: string | null;
  advice: string;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** TWRA's page for a hunting area, built the same way TWRA's own map builds it. */
export function areaLink(p: Record<string, unknown>): string | null {
  const [a, b, c] = [str(p.WMALink2), str(p.WMALink), str(p.ERegLink)];
  if (!a || !b || !c) return null;
  const safe = (s: string) => /^[a-z0-9-]+$/i.test(s);
  return safe(a) && safe(b) && safe(c) ? `https://www.tn.gov/content/tn/twra/${a}/${b}/${c}.html` : null;
}

const ADVICE: Record<TwraKind, string> = {
  hunt: 'Open to hunting. Seasons, permits and area rules apply, so review this area’s regulations in the TWRA Hunting Guide before you go.',
  quota: 'Quota hunts only: you need a quota permit drawn for this area and hunt dates.',
  safety: 'Safety zone: NO HUNTING here.',
  private: 'Private property inside public land: DO NOT TRESPASS.',
  bear: 'Bear reserve: bear hunting is closed or restricted here. Other seasons follow the area’s rules; check TWRA’s bear regulations.',
};

/** Everything TWRA maps at a point, most important first (no-hunting areas lead). */
export function unitsAt(layers: Partial<Record<TwraKind, TwraCollection>>, lat: number, lon: number): TwraUnit[] {
  const order: TwraKind[] = ['safety', 'private', 'quota', 'hunt', 'bear'];
  const out: TwraUnit[] = [];
  const seen = new Set<string>();
  for (const kind of order) {
    for (const f of layers[kind]?.features ?? []) {
      if (!containsPoint(f, lat, lon)) continue;
      const p = f.properties ?? {};
      const name = str(p.Label) || str(p.NAME) || TWRA_LAYERS[kind].label;
      const key = `${kind}:${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const category = str(p.Category);
      out.push({
        kind: kind === 'hunt' && /quota/i.test(category) ? 'quota' : kind,
        name,
        type: str(p.Other),
        manager: str(p.MANAGEMENT),
        acres: typeof p.ACRES === 'number' ? Math.round(p.ACRES) : null,
        region: typeof p.REGION === 'number' ? p.REGION : null,
        link: kind === 'hunt' || kind === 'quota' ? areaLink(p) : null,
        advice: ADVICE[kind === 'hunt' && /quota/i.test(category) ? 'quota' : kind],
      });
    }
  }
  return out;
}
