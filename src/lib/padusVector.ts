// Public hunting land outside Tennessee, from PAD-US 4.1 hosted by USGS on ArcGIS Online (fast,
// unlike the old map-image server). Shapes for the area on screen are fetched as GeoJSON and drawn
// in the app, colored by hunting class; small parcels are skipped when zoomed out.
import L from 'leaflet';
import { CLASS_SQL, classify, HUNT_CLASS, minAcres, MIN_ZOOM, type HuntClass, type PadAttrs } from './publicLand';
export { MIN_ZOOM } from './publicLand';
import { containsPoint, type TwraCollection, type TwraFeature } from './twraLands';

export const PADUS_FEE = 'https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Fee_Managers_PADUS/FeatureServer/0/query';
const FIELDS = 'OBJECTID,Category,Unit_Nm,Loc_Nm,Mang_Name,Loc_Mang,Mang_Type,Des_Tp,Loc_Ds,Pub_Access,GIS_Acres,State_Nm';
const ANY_CLASS = `((${CLASS_SQL.wma}) OR (${CLASS_SQL.open}) OR (${CLASS_SQL.check}))`;
const rgb = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const STYLE: Record<'wma' | 'open' | 'check', L.PathOptions> = {
  wma: { color: rgb(HUNT_CLASS.wma.color), weight: 1.8, fillColor: rgb(HUNT_CLASS.wma.color), fillOpacity: 0.32 },
  open: { color: rgb(HUNT_CLASS.open.color), weight: 1.3, fillColor: rgb(HUNT_CLASS.open.color), fillOpacity: 0.26 },
  check: { color: rgb(HUNT_CLASS.check.color), weight: 1.2, dashArray: '5 4', fillColor: rgb(HUNT_CLASS.check.color), fillOpacity: 0.18 },
};

export interface PadusHandle {
  layer: L.LayerGroup;
  /** Shapes on screen (for "what's here" taps) */
  data: () => TwraFeature[];
  status: () => 'idle' | 'loading' | 'ready' | 'error';
}

export function padusLayer(map: L.Map, opts: { pane?: string; onStatus?: (s: 'idle' | 'loading' | 'ready' | 'error') => void } = {}): PadusHandle {
  const geo = L.geoJSON(undefined, {
    style: (f) => {
      const k = classify((f?.properties ?? {}) as PadAttrs) as HuntClass;
      return k === 'wma' || k === 'open' || k === 'check' ? STYLE[k] : { opacity: 0, fillOpacity: 0 };
    },
    interactive: false,
    ...(opts.pane ? { pane: opts.pane } : {}),
  } as L.GeoJSONOptions);
  const group = L.layerGroup([geo], { attribution: 'Public land: USGS PAD-US 4.1' } as L.LayerOptions);
  let features: TwraFeature[] = [];
  let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  const setStatus = (s: typeof status) => {
    status = s;
    opts.onStatus?.(s);
  };
  let ctrl: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const refresh = async () => {
    if (!map.hasLayer(group)) return;
    const z = map.getZoom();
    if (z < MIN_ZOOM) {
      geo.clearLayers();
      features = [];
      setStatus('idle');
      return;
    }
    ctrl?.abort();
    ctrl = new AbortController();
    const b = map.getBounds().pad(0.15);
    const degPerPixel = (b.getEast() - b.getWest()) / map.getSize().x;
    const min = minAcres(z);
    // POST: the filter is too long for a URL on this host.
    const body = new URLSearchParams({
      where: min ? `${ANY_CLASS} AND GIS_Acres >= ${min}` : ANY_CLASS,
      geometry: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((n) => n.toFixed(4)).join(','),
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: FIELDS,
      outSR: '4326',
      maxAllowableOffset: String(Math.max(0.000005, degPerPixel / 2)),
      geometryPrecision: z >= 12 ? '6' : '5',
      resultRecordCount: '2000',
      f: 'geojson',
    });
    setStatus('loading');
    try {
      const res = await fetch(PADUS_FEE, { method: 'POST', body, signal: ctrl.signal });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as TwraCollection & { error?: unknown };
      if (data.error || !Array.isArray(data.features)) throw new Error('PAD-US query failed');
      features = data.features;
      geo.clearLayers();
      geo.addData(data as never);
      setStatus('ready');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus('error');
    }
  };
  const onMove = () => {
    clearTimeout(timer);
    if (map.getZoom() >= MIN_ZOOM) setStatus('loading');
    timer = setTimeout(refresh, 300);
  };
  map.on('moveend', onMove);
  group.on('add', () => void refresh());
  group.on('remove', () => {
    ctrl?.abort();
    clearTimeout(timer);
    map.off('moveend', onMove);
  });

  return { layer: group, data: () => features, status: () => status };
}

/** PAD-US records at a point, best hunting class first. */
export function padusAt(features: TwraFeature[], lat: number, lon: number): PadAttrs[] {
  const order: HuntClass[] = ['wma', 'open', 'check', 'nohunt', 'private'];
  const seen = new Set<string>();
  return features
    .filter((f) => containsPoint(f, lat, lon))
    .map((f) => f.properties as PadAttrs & { Loc_Nm?: string; Unit_Nm?: string; GIS_Acres?: number })
    .sort((a, b) => order.indexOf(classify(a)) - order.indexOf(classify(b)) || ((b as { GIS_Acres?: number }).GIS_Acres ?? 0) - ((a as { GIS_Acres?: number }).GIS_Acres ?? 0))
    .filter((p) => {
      const k = `${p.Loc_Nm ?? p.Unit_Nm}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
}
