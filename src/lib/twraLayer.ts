// Leaflet layer for TWRA's Tennessee hunting lands: statewide outlines right away (saved on the
// phone), exact boundaries for the area on screen when zoomed in, and WMA entrances up close.
import L from 'leaflet';
import { detailed, entrances, statewide, TN_BOUNDS, TWRA_CREDIT, TWRA_LAYERS, type TwraCollection, type TwraKind } from './twraLands';

const STYLE: Record<TwraKind, L.PathOptions> = {
  hunt: { color: TWRA_LAYERS.hunt.color, weight: 1.8, fillColor: TWRA_LAYERS.hunt.color, fillOpacity: 0.32 },
  quota: { color: TWRA_LAYERS.quota.color, weight: 1.8, dashArray: '6 4', fillColor: TWRA_LAYERS.quota.color, fillOpacity: 0.25 },
  private: { color: '#6e6e6e', weight: 1, fillColor: TWRA_LAYERS.private.color, fillOpacity: 0.55 },
  safety: { color: TWRA_LAYERS.safety.color, weight: 1.2, fillColor: TWRA_LAYERS.safety.color, fillOpacity: 0.5 },
  bear: { color: TWRA_LAYERS.bear.color, weight: 1.6, dashArray: '2 5', fill: false },
};
// Bottom to top: no-hunting and private areas are drawn over the hunting land around them.
const DRAW_ORDER: TwraKind[] = ['hunt', 'quota', 'bear', 'private', 'safety'];
const DETAIL_ZOOM = 12;
const ENTRANCE_ZOOM = 11;

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface TwraLayerHandle {
  layer: L.LayerGroup;
  /** The polygons to check for a spot: exact boundaries if loaded there, else the statewide map */
  dataAt: (lat: number, lon: number) => Partial<Record<TwraKind, TwraCollection>>;
  status: () => 'loading' | 'ready' | 'error';
}

export function twraLayer(map: L.Map, opts: { pane?: string; onStatus?: (s: 'loading' | 'ready' | 'error') => void } = {}): TwraLayerHandle {
  const group = L.layerGroup([], { attribution: TWRA_CREDIT } as L.LayerOptions);
  const geo: Partial<Record<TwraKind, L.GeoJSON>> = {};
  const state: Partial<Record<TwraKind, TwraCollection>> = {};
  const overview: Partial<Record<TwraKind, TwraCollection>> = {};
  let status: 'loading' | 'ready' | 'error' = 'loading';
  const setStatus = (s: typeof status) => {
    status = s;
    opts.onStatus?.(s);
  };
  for (const k of DRAW_ORDER) {
    geo[k] = L.geoJSON(undefined, { style: () => STYLE[k], interactive: false, ...(opts.pane ? { pane: opts.pane } : {}) } as L.GeoJSONOptions);
    group.addLayer(geo[k]!);
  }
  let detailBox: L.LatLngBounds | null = null;
  const show = (k: TwraKind, data: TwraCollection) => {
    state[k] = data;
    geo[k]!.clearLayers();
    geo[k]!.addData(data as never);
  };

  // Statewide first.
  let ctrl = new AbortController();
  Promise.allSettled(DRAW_ORDER.map((k) => statewide(k, ctrl.signal).then((d) => ((overview[k] = d), show(k, d)))))
    .then((r) => setStatus(r.some((x) => x.status === 'fulfilled') ? 'ready' : 'error'))
    .then(() => refine());

  // Exact boundaries for the view when zoomed in; back to the overview when zoomed out.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refine = () => {
    if (!map.hasLayer(group)) return;
    const z = map.getZoom();
    const b = map.getBounds();
    const tn = L.latLngBounds([TN_BOUNDS.south, TN_BOUNDS.west], [TN_BOUNDS.north, TN_BOUNDS.east]);
    if (z < DETAIL_ZOOM || !tn.intersects(b)) {
      detailBox = null;
      for (const k of DRAW_ORDER) if (overview[k] && state[k] !== overview[k]) show(k, overview[k]!);
      if (status === 'loading' && Object.keys(overview).length) setStatus('ready');
      return;
    }
    ctrl.abort();
    ctrl = new AbortController();
    const signal = ctrl.signal;
    const bbox: [number, number, number, number] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    const degPerPixel = (b.getEast() - b.getWest()) / map.getSize().x;
    setStatus('loading');
    Promise.allSettled(
      DRAW_ORDER.map((k) =>
        detailed(k, bbox, degPerPixel, signal).then((d) => {
          if (!signal.aborted) show(k, d);
        }),
      ),
    ).then((r) => {
      if (signal.aborted) return;
      // Exact boundaries only count for this box if every layer arrived.
      detailBox = r.every((x) => x.status === 'fulfilled') ? L.latLngBounds([bbox[1], bbox[0]], [bbox[3], bbox[2]]) : null;
      if (!detailBox) for (const k of DRAW_ORDER) if (overview[k]) show(k, overview[k]!);
      setStatus('ready');
    });
  };
  const onMove = () => {
    clearTimeout(timer);
    // Moving into detail range: answers wait for the exact boundaries.
    if (map.getZoom() >= DETAIL_ZOOM && status !== 'error') setStatus('loading');
    timer = setTimeout(refine, 350);
  };
  map.on('moveend', onMove);

  // Entrances with directions, once zoomed in.
  const entranceLayer = L.layerGroup();
  group.addLayer(entranceLayer);
  let entranceData: TwraCollection | null = null;
  const drawEntrances = () => {
    entranceLayer.clearLayers();
    if (!entranceData || map.getZoom() < ENTRANCE_ZOOM) return;
    const b = map.getBounds().pad(0.2);
    for (const f of entranceData.features) {
      if (f.geometry?.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      if (!b.contains([lat, lon])) continue;
      const p = f.properties;
      const dest = `${lat.toFixed(5)},${lon.toFixed(5)}`;
      L.marker([lat, lon], {
        icon: L.divIcon({ className: 'twra-entrance', html: '<span>➜</span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
        title: `${p.WMA ?? 'WMA'} entrance`,
      })
        .bindPopup(
          `<strong>${esc(p.WMA)} entrance</strong>${p.Entrance_R ? `<br>${esc(p.Entrance_R)}` : ''}<br><a href="https://www.google.com/maps/dir/?api=1&destination=${dest}" target="_blank" rel="noreferrer">Directions</a>`,
        )
        .addTo(entranceLayer);
    }
  };
  entrances()
    .then((d) => {
      entranceData = d;
      drawEntrances();
    })
    .catch(() => {});
  map.on('zoomend moveend', drawEntrances);

  group.on('remove', () => {
    ctrl.abort();
    clearTimeout(timer);
    map.off('moveend', onMove);
    map.off('zoomend moveend', drawEntrances);
  });

  return {
    layer: group,
    dataAt: (lat, lon) => (detailBox && detailBox.contains([lat, lon]) ? state : Object.keys(overview).length ? overview : state),
    status: () => status,
  };
}
