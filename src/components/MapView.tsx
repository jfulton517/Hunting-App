import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { fromPadus, fromTwra, landPopupHtml, type LandInfo } from '../lib/landInfo';
import { addLocateControl, whenLoaded } from '../lib/locateControl';
import { padusAt, padusLayer, type PadusHandle } from '../lib/padusVector';
import { parcelLayer } from '../lib/parcelLayer';
import { heatLayer, type HeatLayer } from '../lib/heatLayer';
import { markWeight } from '../lib/scouting';
import { assessorLink, parcelAt, PARCEL_MIN_ZOOM, type ParcelLookup } from '../lib/parcels';
import { lookupRegion } from '../lib/geoState';
import { inTnBounds, unitsAt } from '../lib/twraLands';
import { twraLayer, type TwraLayerHandle } from '../lib/twraLayer';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data/store';
import { newId, type Camera, type Mark, type MarkKind, type Stand, type Track } from '../lib/data/types';
import { brandById, CAMERA_BRANDS } from '../lib/cameraBrands';
import type { DayForecast } from '../lib/forecast';
import { bearingDeg, destination, distanceM, wedge } from '../lib/geo';
import { ringYards, WEAPONS } from '../lib/weapons';
import { saveTopoArea, savedArea } from '../lib/offlineTiles';
import { camerasForPlace, standsForPlace } from '../lib/placeStands';
import { topoTileLayer } from '../lib/topoLayer';
import { occupiedStands } from '../lib/sharing';
import { celebrateHarvest } from '../lib/celebrate';
import { getPrecisePosition, type Place } from '../lib/location';
import { placeKey } from '../lib/placeWeather';
import { scentCone } from '../lib/scentCoach';
import { huntability } from '../lib/scoring';
import { formatDay, formatTime, HOUR } from '../lib/time';
import { compass, compass8, COMPASS_8, type Compass8, type HourWeather } from '../lib/weather';
import { FACING_NAME, STRUCTURE_ICON, STRUCTURE_LABEL, standStructure, windFit, windsForFacing } from '../lib/wind';
import type { StandStructure } from '../lib/data/types';
import { KEY_SPOTS, MARK_CATEGORY, MARK_INFO, newTrackName, summarizeTrack, TURKEY_SPOTS } from '../lib/tracking';
import { gobbleLine, triangulate } from '../lib/turkeyScout';
import { ShotTracker } from './ShotTracker';
import { scoreColor } from './ui';

type Basemap = 'satellite' | 'topo';
const DEG: Record<Compass8, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

// What the hunter can switch on and off on the map.
type LayerKey = 'stands' | 'cameras' | 'deer' | 'turkey' | 'habitat' | 'landowner' | 'recovery';
const LAYER_DEFS: { key: LayerKey; icon: string; label: string }[] = [
  { key: 'stands', icon: '🪜', label: 'Stands & blinds' },
  { key: 'cameras', icon: '📷', label: 'Trail cameras' },
  { key: 'deer', icon: '🦌', label: 'Deer sign' },
  { key: 'turkey', icon: '🦃', label: 'Turkey sign' },
  { key: 'habitat', icon: '🌽', label: 'Food & cover' },
  { key: 'landowner', icon: '🏠', label: 'Landowner' },
  { key: 'recovery', icon: '🩸', label: 'Shot trail' },
];
const ALL_ON = (): Record<LayerKey, boolean> => ({ stands: true, cameras: true, deer: true, turkey: true, habitat: true, landowner: true, recovery: true });

type WhenKey = 'all' | 'season' | '30' | '7';
const WHEN_DEFS: { key: WhenKey; label: string }[] = [
  { key: 'all', label: 'All time' },
  { key: 'season', label: 'This season' },
  { key: '30', label: '30 days' },
  { key: '7', label: '7 days' },
];
const DAY_MS = 86400e3;
/** Oldest scouting sign to show. 'This season' = since the opener (Sep 1 for deer, Mar 1 for turkey). */
function whenCutoff(when: WhenKey, turkey: boolean, now = Date.now()): number {
  if (when === 'all') return 0;
  if (when === '7') return now - 7 * DAY_MS;
  if (when === '30') return now - 30 * DAY_MS;
  const month = turkey ? 2 : 8; // March or September (0-based)
  const d = new Date(now);
  const thisYear = new Date(d.getFullYear(), month, 1).getTime();
  return thisYear <= now ? thisYear : new Date(d.getFullYear() - 1, month, 1).getTime();
}

const TILES: Record<Basemap, { url: string; attribution: string; maxNativeZoom: number }> = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    maxNativeZoom: 19,
  },
  topo: {
    url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
    attribution: 'USGS The National Map',
    maxNativeZoom: 16,
  },
};

type TapMode = { type: 'stand' } | { type: 'camera' } | { type: 'measure' } | { type: 'place'; standId: string } | { type: 'aim'; standId: string } | { type: 'mark'; kind: MarkKind; trackId: string | null } | { type: 'direction'; trackId: string };

const esc = (x: string) => x.replace(/[<>&"]/g, '');
function markIcon(m: Mark, selected: boolean, small = false) {
  const info = MARK_INFO[m.kind];
  const s = small ? 15 : 26;
  return L.divIcon({
    className: '',
    html: `<div class="map-mark ${m.track_id ? 'track' : 'spot'} ${small ? 'small' : ''} ${m.kind} ${selected ? 'sel' : ''}" title="${esc(info.label)}">${info.icon}</div>`,
    iconSize: [s, s],
    iconAnchor: [s / 2, s / 2],
  });
}

interface Draft {
  id: string;
  lat: number;
  lon: number;
  name: string;
  kind: 'stand' | 'blind';
  structure: StandStructure | null;
  all_around: boolean | null;
  facing: Compass8 | null;
  isNew: boolean;
}

/** Wind works when it blows from a direction the setup is built for; blinds are forgiving. */
export function standWindOk(s: Pick<Stand, 'winds' | 'facing' | 'kind' | 'structure' | 'all_around'>, windDeg: number | null): boolean | null {
  const fit = windFit(s, windDeg);
  return fit === 'unknown' ? null : fit !== 'bad';
}

function standIcon(s: { kind: 'stand' | 'blind'; structure?: StandStructure | null; name: string }, ok: boolean | null, selected: boolean) {
  const cls = ok == null ? 'unknown' : ok ? 'ok' : 'bad';
  return L.divIcon({
    className: '',
    html: `<div class="map-pin ${cls} ${selected ? 'sel' : ''}"><span>${STRUCTURE_ICON[standStructure(s)]}</span></div><div class="map-pin-label">${s.name.replace(/[<>&"]/g, '')}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

/** Satellite / topo map of the hunting spot: wind and scent cones by hour, and stands you can drop, drag and edit. */
export function MapView({ days, wx, tz, place }: { days: DayForecast[]; wx: Map<number, HourWeather>; tz: string; place: Place }) {
  const { rows, save, remove, settings, partnerHunts } = useData();
  const occupied = occupiedStands(partnerHunts);
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const onTapRef = useRef<((lat: number, lon: number) => void) | null>(null);
  // With no signal, start on the topo map (it can be saved for offline use).
  const [showLand, setShowLand] = useState(false);
  const landLayer = useRef<PadusHandle | null>(null);
  const twraLand = useRef<TwraLayerHandle | null>(null);
  const [showLines, setShowLines] = useState(false);
  const linesLayer = useRef<L.TileLayer | null>(null);
  const outline = useRef<L.Polygon | null>(null);
  const parcelReq = useRef<AbortController | null>(null);
  const [parcel, setParcel] = useState<{ lat: number; lon: number; res: ParcelLookup | null; county?: string | null } | null>(null);
  const [ownerNote, setOwnerNote] = useState('');
  const [basemap, setBasemap] = useState<Basemap>(() => (typeof navigator !== 'undefined' && !navigator.onLine ? 'topo' : 'satellite'));
  const [topoSaved, setTopoSaved] = useState(() => savedArea(place.lat, place.lon));
  const [topoProgress, setTopoProgress] = useState<string | null>(null);
  const [pick, setPick] = useState<TapMode | null>(null);
  const adding = pick != null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gpsErr, setGpsErr] = useState<string | null>(null);
  const [spotMenu, setSpotMenu] = useState(false);
  const [trackId, setTrackId] = useState<string | null>(() => rows.tracks.filter((x) => x.status === 'open').sort((a, b) => b.shot_at.localeCompare(a.shot_at))[0]?.id ?? null);
  const [selMark, setSelMark] = useState<Mark | null>(null);
  const [busy, setBusy] = useState(false);
  const [rings, setRings] = useState(false);
  const [locked, setLocked] = useState(true);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(ALL_ON);
  const [markSize, setMarkSize] = useState<'full' | 'small'>('full');
  const [when, setWhen] = useState<WhenKey>('all');
  const [layersOpen, setLayersOpen] = useState(false);
  // Forecast map: default to a heat map of scouting sign (areas, not a pile of icons).
  const [mapMode, setMapMode] = useState<'markers' | 'heat'>('heat');
  const heat = useRef<HeatLayer | null>(null);
  const toggleLayer = (k: LayerKey) => setLayers((l) => ({ ...l, [k]: !l[k] }));
  const [camDraft, setCamDraft] = useState<Camera | null>(null);
  const [measure, setMeasure] = useState<[number, number][]>([]);
  const turkeyMode = settings.species === 'turkey';
  const ringWeapon = settings.species === 'turkey' ? settings.turkeyWeapon : settings.deerWeapon;
  const ringList = ringYards(ringWeapon, settings.species, settings.maxShotYards);
  const track = rows.tracks.find((x) => x.id === trackId) ?? null;

  // Hours to scrub through: now through the next 48 hours that have weather.
  const hours = useMemo(() => {
    const start = Math.floor(Date.now() / HOUR) * HOUR;
    return Array.from({ length: 48 }, (_, i) => start + i * HOUR).filter((t) => wx.has(t));
  }, [wx]);
  const [idx, setIdx] = useState(0);
  const t = hours[Math.min(idx, hours.length - 1)] ?? null;
  const w = t != null ? wx.get(t) ?? null : null;
  const windDeg = w && w.windMph >= 1 ? w.windDirDeg : null;
  const hourScore = t != null ? days.flatMap((d) => d.hours).find((h) => h.t === t) : undefined;
  const saved = rows.places.find((p) => placeKey(p) === placeKey(place));
  // Only this property's stands and blinds.
  const myStands = standsForPlace(rows.stands, saved, place);
  const stands = myStands.filter((s) => s.lat != null && s.lon != null);
  const unplaced = myStands.filter((s) => s.lat == null || s.lon == null);
  const cameras = camerasForPlace(rows.cameras, saved, place).filter((c) => c.lat != null && c.lon != null);

  // Heat-map points: scouting sign in the chosen layers/time window, weighted by how much it
  // says about deer (or turkey) activity now. This is what the heat map is built from.
  const heatPts = useMemo(() => {
    const cutoff = whenCutoff(when, turkeyMode);
    return rows.marks
      .filter((m) => {
        if (m.track_id) return false;
        const cat = MARK_CATEGORY[m.kind];
        if (cat === 'landowner' || cat === 'track') return false;
        if (!layers[cat]) return false;
        return !cutoff || Date.parse(m.t) >= cutoff;
      })
      .map((m) => ({ lat: m.lat, lon: m.lon, weight: markWeight(settings.species, m) }))
      .filter((p) => p.weight > 0);
  }, [rows.marks, layers, when, turkeyMode, settings.species]);

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([place.lat, place.lon], 16);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => onTapRef.current?.(e.latlng.lat, e.latlng.lng));
    // Go to my location: blue dot that follows you while you walk the property.
    const removeLocate = addLocateControl(m, {
      zoom: 17,
      onFirstFix: async (f) => {
        setGpsErr(null);
        // With Public land on, show the land you're standing on (once its map has loaded).
        await whenLoaded([() => twraLand.current?.status(), () => landLayer.current?.status()]);
        onTapRef.current?.(f.lat, f.lon);
      },
      onError: setGpsErr,
    });
    setTimeout(() => m.invalidateSize(), 50);
    return () => {
      removeLocate();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recenter when the hunting spot changes.
  useEffect(() => {
    map.current?.setView([place.lat, place.lon], map.current.getZoom());
  }, [place.lat, place.lon]);

  // Basemap
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    tiles.current?.remove();
    const tdef = TILES[basemap];
    const opts = { attribution: tdef.attribution, maxNativeZoom: tdef.maxNativeZoom, maxZoom: 20 };
    tiles.current = (basemap === 'topo' ? topoTileLayer(tdef.url, opts) : L.tileLayer(tdef.url, opts)).addTo(m);
  }, [basemap]);

  // Public land (USGS PAD-US), colored by public access.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (showLand && !landLayer.current) {
      landLayer.current = padusLayer(m);
      landLayer.current.layer.addTo(m);
      // Tennessee: TWRA's own map of lands open to hunting.
      twraLand.current = twraLayer(m);
      twraLand.current.layer.addTo(m);
    }
    if (!showLand && landLayer.current) {
      landLayer.current.layer.remove();
      landLayer.current = null;
      twraLand.current?.layer.remove();
      twraLand.current = null;
    }
  }, [showLand]);

  // Property lines (parcels), nationwide from zoom 15 in.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (showLines && !linesLayer.current) {
      linesLayer.current = parcelLayer().addTo(m);
      if (m.getZoom() < PARCEL_MIN_ZOOM) m.setZoom(PARCEL_MIN_ZOOM);
    }
    if (!showLines && linesLayer.current) {
      linesLayer.current.remove();
      linesLayer.current = null;
      outline.current?.remove();
      outline.current = null;
      parcelReq.current?.abort();
      setParcel(null);
    }
  }, [showLines]);

  // Scouting heat map (Forecast map): a warm density cloud instead of a pile of icons.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (mapMode !== 'heat') {
      heat.current?.remove();
      heat.current = null;
      return;
    }
    if (!heat.current) heat.current = heatLayer(heatPts).addTo(m);
    else heat.current.setData(heatPts);
  }, [mapMode, heatPts]);

  // Tap a parcel: outline it and look up its details.
  const lookUpParcel = async (lat: number, lon: number) => {
    parcelReq.current?.abort();
    const ac = new AbortController();
    parcelReq.current = ac;
    outline.current?.remove();
    outline.current = null;
    setOwnerNote('');
    setParcel({ lat, lon, res: null });
    try {
      const res = await parcelAt(lat, lon, ac.signal);
      if (ac.signal.aborted) return;
      setParcel({ lat, lon, res });
      const m = map.current;
      if (res.kind === 'found' && res.parcel.rings.length && m) {
        outline.current = L.polygon(res.parcel.rings, { color: '#ffd23f', weight: 3, fillColor: '#ffd23f', fillOpacity: 0.12, interactive: false }).addTo(m);
      }
      // No statewide record here (a self-maintained county): find the county so we can link to its assessor.
      if (res.kind === 'none' && res.reason === 'no-parcel') {
        const region = await lookupRegion(lat, lon, ac.signal).catch(() => null);
        if (!ac.signal.aborted) setParcel((p) => (p && p.lat === lat && p.lon === lon ? { ...p, county: region?.county ?? null } : p));
      }
    } catch {
      /* replaced by a newer tap */
    }
  };

  // Stands, scent cones, facing lines and cameras for the selected hour.
  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    // Turkeys can't smell you: no scent cones or wind checks in turkey mode.
    const cone = w && !turkeyMode ? scentCone(w.windDirDeg, w.windMph, w.gustMph) : null;
    if (layers.stands)
      for (const s of stands) {
        const ok = turkeyMode ? null : standWindOk(s, windDeg);
        const sel = draft?.id === s.id;
        if (cone && windDeg != null)
          L.polygon(wedge(s.lat!, s.lon!, cone.bearing, cone.half, cone.meters), { color: ok === false ? '#e85c46' : '#e8893a', weight: 1, fillOpacity: ok === false ? 0.35 : 0.2, interactive: false }).addTo(g);
        if (s.facing) L.polyline([[s.lat!, s.lon!], destination(s.lat!, s.lon!, DEG[s.facing], 70)], { color: '#ffffff', weight: 2, dashArray: '4 4', interactive: false }).addTo(g);
        const mk = L.marker([s.lat!, s.lon!], { icon: standIcon(occupied.has(s.id) ? { ...s, name: `${s.name} · partner here` } : s, ok, sel), draggable: !locked, title: s.name }).addTo(g);
        mk.on('click', () => setDraft({ id: s.id, lat: s.lat!, lon: s.lon!, name: s.name, kind: s.kind, structure: s.structure ?? null, all_around: s.all_around ?? null, facing: s.facing ?? null, isNew: false }));
        mk.on('dragend', () => {
          const p = mk.getLatLng();
          save('stands', { ...s, lat: Number(p.lat.toFixed(6)), lon: Number(p.lng.toFixed(6)) });
        });
      }
    if (layers.cameras)
      for (const c of cameras) {
        const cm = L.marker([c.lat!, c.lon!], {
          icon: L.divIcon({ className: '', html: `<div class="map-cam" title="${c.name.replace(/[<>&"]/g, '')}">📷</div><div class="map-pin-label">${c.name.replace(/[<>&"]/g, '')}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }),
          draggable: !locked,
        }).addTo(g);
        cm.on('click', () => setCamDraft(c));
        cm.on('dragend', () => {
          const pos = cm.getLatLng();
          save('cameras', { ...c, lat: Number(pos.lat.toFixed(6)), lon: Number(pos.lng.toFixed(6)) });
        });
      }
    // Range rings around each stand for your weapon (yards → meters).
    if (rings && layers.stands)
      for (const st of stands)
        ringList.forEach((yd, i) => {
          const last = i === ringList.length - 1;
          L.circle([st.lat!, st.lon!], { radius: yd / 1.09361, color: last ? '#ffd60a' : '#ffffff', weight: last ? 2 : 1, opacity: 0.9, fill: false, dashArray: last ? undefined : '3 5', interactive: false }).addTo(g);
          L.marker(destination(st.lat!, st.lon!, 0, yd / 1.09361), { icon: L.divIcon({ className: '', html: `<div class="ring-label">${yd}</div>`, iconSize: [28, 14], iconAnchor: [14, 7] }), interactive: false }).addTo(g);
        });
    // Measuring line: tap two points.
    if (measure.length) {
      measure.forEach((pt) => L.circleMarker(pt, { radius: 5, color: '#fff', weight: 2, fillColor: '#2f80ed', fillOpacity: 1, interactive: false }).addTo(g));
      if (measure.length === 2) {
        const [a, b] = measure;
        const yd = Math.round(distanceM(a[0], a[1], b[0], b[1]) * 1.09361);
        L.polyline([a, b], { color: '#2f80ed', weight: 3, interactive: false })
          .bindTooltip(`${yd} yd · ${compass(bearingDeg(a[0], a[1], b[0], b[1]))}`, { permanent: true, direction: 'center', className: 'map-yd' })
          .addTo(g);
      }
    }
    // Key spots (scrapes, rubs, beds...) and the open track's recovery marks.
    // The layers panel picks which categories show; the "from when" filter hides older scouting sign.
    const cutoff = whenCutoff(when, turkeyMode);
    const shown = rows.marks.filter((m) => {
      if (m.track_id) return layers.recovery && m.track_id === trackId;
      const cat = MARK_CATEGORY[m.kind];
      const key: LayerKey = cat === 'track' ? 'recovery' : cat;
      if (!layers[key]) return false;
      // In heat mode the scouting sign becomes the heat cloud; keep landowner pins as icons.
      if (mapMode === 'heat' && cat !== 'landowner') return false;
      // Landowner pins don't go stale; aging sign (deer/turkey/habitat) respects the time filter.
      if (cat !== 'landowner' && cutoff && Date.parse(m.t) < cutoff) return false;
      return true;
    });
    for (const m of shown) {
      const mk = L.marker([m.lat, m.lon], { icon: markIcon(m, selMark?.id === m.id, !m.track_id && markSize === 'small'), title: MARK_INFO[m.kind].label, draggable: !locked }).addTo(g);
      mk.on('click', () => setSelMark(m));
      mk.on('dragend', () => {
        const p = mk.getLatLng();
        save('marks', { ...m, lat: Number(p.lat.toFixed(6)), lon: Number(p.lng.toFixed(6)) });
      });
    }
    // Gobble bearings and where they cross (likely roost).
    for (const m of shown) {
      const line = m.kind === 'gobble' ? gobbleLine(m) : null;
      if (line) L.polyline(line, { color: '#c77dff', weight: 2, dashArray: '6 6', interactive: false }).addTo(g);
    }
    const tri = layers.turkey ? triangulate(rows.marks.filter((m) => Date.now() - Date.parse(m.t) < 7 * 86400e3)) : null;
    if (tri) {
      L.circle([tri.lat, tri.lon], { radius: 60, color: '#c77dff', weight: 2, fillOpacity: 0.12, interactive: false }).addTo(g);
      L.marker([tri.lat, tri.lon], { icon: L.divIcon({ className: '', html: '<div class="map-tri">🌲 Likely roost</div>', iconSize: [96, 20], iconAnchor: [48, 10] }), interactive: false }).addTo(g);
    }
    if (track) {
      const sum = summarizeTrack(track, rows.marks);
      if (sum.shooter && sum.hit)
        L.polyline([[sum.shooter.lat, sum.shooter.lon], [sum.hit.lat, sum.hit.lon]], { color: '#ffffff', weight: 2, interactive: false })
          .bindTooltip(`${sum.shotYards} yd`, { permanent: true, direction: 'center', className: 'map-yd' })
          .addTo(g);
      if (sum.trail.length > 1) L.polyline(sum.trail.map((m) => [m.lat, m.lon] as [number, number]), { color: '#ff3b30', weight: 3, dashArray: '6 6', interactive: false }).addTo(g);
      if (sum.hit && sum.ranDeg != null) {
        const end = destination(sum.hit.lat, sum.hit.lon, sum.ranDeg, 80);
        L.polyline([[sum.hit.lat, sum.hit.lon], end], { color: '#ffd60a', weight: 4, interactive: false }).addTo(g);
        L.marker(end, { icon: L.divIcon({ className: '', html: `<div class="map-run" style="transform: rotate(${sum.ranDeg}deg)">▲</div>`, iconSize: [22, 22], iconAnchor: [11, 11] }), interactive: false }).addTo(g);
      }
    }
    if (draft?.isNew) {
      if (cone && windDeg != null) L.polygon(wedge(draft.lat, draft.lon, cone.bearing, cone.half, cone.meters), { color: '#6fb3ff', weight: 1, fillOpacity: 0.2, interactive: false }).addTo(g);
      L.marker([draft.lat, draft.lon], { icon: standIcon({ kind: draft.kind, structure: draft.structure, name: draft.name || 'New' }, draft.facing && windDeg != null ? windsForFacing(draft.facing).includes(compass8(windDeg)) : null, true) }).addTo(g);
    }
  }, [turkeyMode, stands, cameras, w, windDeg, draft, save, rows.marks, track, trackId, selMark, rings, measure, locked, layers, markSize, when, mapMode, ringList.join(), [...occupied.keys()].join()]);

  const placeId = saved?.id ?? null;

  /** Add or move a mark. Shot spot, hit site and recovery are one per track (re-marking moves them). */
  const addMark = async (kind: MarkKind, lat: number, lon: number, tId: string | null, detail: string | null = null) => {
    const single = ['shooter', 'hit', 'recovered'].includes(kind);
    const existing = single && tId ? rows.marks.find((m) => m.track_id === tId && m.kind === kind) : null;
    const m: Mark = existing
      ? { ...existing, lat, lon, t: new Date().toISOString() }
      : { id: newId(), place_id: placeId, track_id: tId, kind, lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)), bearing: null, detail, note: '', t: new Date().toISOString() };
    await save('marks', m);
    if (kind === 'recovered' && track) {
      await save('tracks', { ...track, status: 'recovered' });
      if (track.status !== 'recovered') celebrateHarvest({ species: track.species, label: 'Recovered. Great tracking job.' });
    }
    return m;
  };

  const setRunDir = async (deg: number) => {
    const hit = rows.marks.find((m) => m.track_id === trackId && m.kind === 'hit');
    if (hit) await save('marks', { ...hit, bearing: Math.round(deg) });
  };

  onTapRef.current = (lat: number, lon: number) => {
    const p = pick;
    if (!p) {
      if (showLines) lookUpParcel(lat, lon);
      // Public land on: tap a spot to see what it is and where its rules are.
      const m = map.current;
      if (!showLand || !m) return;
      let info: LandInfo[] = [];
      if (inTnBounds(lat, lon) && twraLand.current) info = unitsAt(twraLand.current.dataAt(lat, lon), lat, lon).map((u) => fromTwra(u));
      if (!info.length && landLayer.current) info = padusAt(landLayer.current.data(), lat, lon).map((a) => fromPadus(a));
      L.popup({ maxWidth: Math.min(300, m.getSize().x - 96), minWidth: Math.min(240, m.getSize().x - 96), className: 'land-popup', autoPanPaddingTopLeft: [54, 96], autoPanPaddingBottomRight: [16, 24] }).setLatLng([lat, lon]).setContent(landPopupHtml(info)).openOn(m);
      return;
    }
    if (p.type === 'measure') {
      // First tap starts a new measurement; second tap finishes it (stays in measure mode).
      setMeasure((m) => (m.length === 1 ? [m[0], [lat, lon]] : [[lat, lon]]));
      return;
    }
    if (p.type === 'stand') {
      setDraft({ id: newId(), lat, lon, name: '', kind: 'stand', structure: 'tree', all_around: null, facing: null, isNew: true });
      setPick(null);
    } else if (p.type === 'camera') {
      setCamDraft({ id: newId(), place_id: placeId, name: '', lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)), notes: '', brand: rows.cameras[rows.cameras.length - 1]?.brand ?? 'other', date_order: 'auto', stand_id: null } as Camera);
      setPick(null);
    } else if (p.type === 'place') {
      const st = rows.stands.find((x) => x.id === p.standId);
      if (st) save('stands', { ...st, lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) });
      setPick(null);
    } else if (p.type === 'aim') {
      const st = rows.stands.find((x) => x.id === p.standId);
      if (st && st.lat != null && st.lon != null) {
        const f = compass8(bearingDeg(st.lat, st.lon, lat, lon));
        save('stands', { ...st, facing: f, winds: windsForFacing(f) });
        if (draft?.id === st.id) setDraft({ ...draft, facing: f });
      }
      setPick(null);
    } else if (p.type === 'direction') {
      const hit = rows.marks.find((m) => m.track_id === p.trackId && m.kind === 'hit');
      if (hit) setRunDir(bearingDeg(hit.lat, hit.lon, lat, lon));
      setPick(null);
    } else {
      // A gobble is marked where you were listening; then pick the direction you heard it.
      addMark(p.kind, lat, lon, p.trackId).then((m) => p.kind === 'gobble' && setSelMark(m));
      // Keep tapping to drop a series of blood marks.
      if (p.kind !== 'blood') setPick(null);
    }
  };

  const markHere = async (kind: MarkKind, detail?: string) => {
    setBusy(true);
    setGpsErr(null);
    try {
      const pos = await getPrecisePosition();
      await addMark(kind, pos.lat, pos.lon, track?.id ?? null, detail ?? null);
      map.current?.setView([pos.lat, pos.lon], Math.max(map.current.getZoom(), 18));
      if (pos.accuracy > 25) setGpsErr(`GPS accuracy is about ${Math.round(pos.accuracy * 1.09)} yards. Drag the mark if it's off.`);
    } catch (e) {
      setGpsErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const startTrack = async () => {
    const tr: Track = { id: newId(), place_id: placeId, name: newTrackName(), species: 'deer', weapon: null, shot_at: new Date().toISOString(), evidence: null, status: 'open', note: '' };
    await save('tracks', tr);
    setTrackId(tr.id);
    setSpotMenu(false);
    setPick(null);
  };

  const deleteTrack = async () => {
    if (!track || !confirm(`Delete ${track.name} and its marks?`)) return;
    for (const m of rows.marks.filter((x) => x.track_id === track.id)) await remove('marks', m.id);
    await remove('tracks', track.id);
    setTrackId(null);
  };

  const saveDraft = async () => {
    if (!draft) return;
    const existing = rows.stands.find((s) => s.id === draft.id);
    const facing = draft.facing;
    // New stands are saved to this property (saving the property first if needed).
    let placeIdForStand = saved?.id ?? null;
    if (!existing && !saved) {
      const np = { id: newId(), name: place.name, lat: place.lat, lon: place.lon, is_primary: rows.places.length === 0 };
      await save('places', np);
      placeIdForStand = np.id;
    }
    const stand: Stand = {
      ...(existing ?? { place_id: placeIdForStand, notes: '', winds: [] }),
      id: draft.id,
      name: draft.name.trim() || (draft.kind === 'blind' ? 'New blind' : 'New stand'),
      kind: draft.kind,
      structure: draft.structure,
      all_around: draft.all_around,
      lat: Number(draft.lat.toFixed(6)),
      lon: Number(draft.lon.toFixed(6)),
      facing,
      winds: facing ? windsForFacing(facing) : existing?.winds ?? [],
    } as Stand;
    await save('stands', stand);
    setDraft(null);
  };

  const setFacing = (st: Stand, f: Compass8) => save('stands', { ...st, facing: f, winds: windsForFacing(f) });
  const showStand = (st: Stand) => {
    if (st.lat == null || st.lon == null) return;
    map.current?.setView([st.lat, st.lon], Math.max(map.current.getZoom(), 17));
    el.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const tapFor = (mode: TapMode) => {
    setPick(mode);
    setDraft(null);
    el.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const placeOnMap = (s: Stand) => {
    const c = map.current?.getCenter();
    if (!c) return;
    save('stands', { ...s, lat: Number(c.lat.toFixed(6)), lon: Number(c.lng.toFixed(6)) });
  };

  return (
    <section className="map-view">
      <div className="map-toolbar">
        <div className="seg mini">
          {(['satellite', 'topo'] as const).map((b) => (
            <button key={b} className={basemap === b ? 'active' : ''} onClick={() => setBasemap(b)}>
              {b === 'satellite' ? 'Satellite' : 'Topo'}
            </button>
          ))}
        </div>
        <button className={`btn small ${showLand ? 'primary' : 'ghost'}`} onClick={() => setShowLand(!showLand)} title="Show public hunting land">
          Public land
        </button>
        <button className={`btn small ${showLines ? 'primary' : 'ghost'}`} onClick={() => setShowLines(!showLines)} title="Show property lines; tap a parcel for its details">
          Property lines
        </button>
        <button className={`btn small ${rings ? 'primary' : 'ghost'}`} onClick={() => {
            const on = !rings;
            setRings(on);
            // Zoom in so bow-range rings are readable (gun ranges need less zoom).
            const m = map.current;
            const target = draft && !draft.isNew ? [draft.lat, draft.lon] : stands[0] ? [stands[0].lat!, stands[0].lon!] : null;
            const z = ringList[ringList.length - 1] > 100 ? 17 : 19;
            if (on && m && target && m.getZoom() < z) m.setView(target as [number, number], z);
          }} title={`Range rings for your ${WEAPONS[ringWeapon].label.toLowerCase()}`}>
          ◎
        </button>
        <button
          className={`btn small ${pick?.type === 'measure' ? 'primary' : 'ghost'}`}
          title="Measure distance"
          onClick={() => {
            if (pick?.type === 'measure') {
              setPick(null);
              setMeasure([]);
            } else {
              setPick({ type: 'measure' });
              setMeasure([]);
            }
          }}
        >
          📏
        </button>
        <button
          className={`btn small ${locked ? 'primary' : 'ghost'}`}
          title={locked ? 'Pins are locked so you don’t move them by accident. Tap to unlock and drag.' : 'Pins can be dragged. Tap to lock them in place.'}
          onClick={() => setLocked(!locked)}
        >
          {locked ? '🔒 Locked' : '🔓 Move'}
        </button>
        {(() => {
          const filtering = LAYER_DEFS.some((d) => !layers[d.key]) || when !== 'all' || markSize === 'small';
          return (
            <button
              className={`btn small ${layersOpen || filtering ? 'primary' : 'ghost'}`}
              title="Choose what shows on the map, and how far back to show scouting sign."
              onClick={() => setLayersOpen(!layersOpen)}
            >
              🗂️ Layers{filtering ? ' •' : ''}
            </button>
          );
        })()}
      </div>
      {layersOpen && (
        <div className="card map-layers">
          <div className="row wrap map-layers-mode">
            <span className="small muted">Scouting sign as</span>
            <div className="seg mini">
              <button className={mapMode === 'heat' ? 'active' : ''} onClick={() => setMapMode('heat')}>🔥 Heat map</button>
              <button className={mapMode === 'markers' ? 'active' : ''} onClick={() => setMapMode('markers')}>📍 Icons</button>
            </div>
          </div>
          {mapMode === 'heat' && (
            <div className="heat-legend small muted">
              <span>Light sign</span>
              <i className="heat-ramp" aria-hidden />
              <span>Hot zone</span>
            </div>
          )}
          <div className="map-layers-grid">
            {LAYER_DEFS.map(({ key, icon, label }) => (
              <button key={key} className={`layer-chip ${layers[key] ? 'on' : 'off'}`} onClick={() => toggleLayer(key)} aria-pressed={layers[key]}>
                <span className="layer-check">{layers[key] ? '✓' : ''}</span>
                <span className="layer-ico">{icon}</span> {label}
              </button>
            ))}
          </div>
          <div className="map-layers-opts">
            {mapMode === 'markers' && (
              <div className="row wrap">
                <span className="small muted">Marker size</span>
                <div className="seg mini">
                  {(['full', 'small'] as const).map((s) => (
                    <button key={s} className={markSize === s ? 'active' : ''} onClick={() => setMarkSize(s)}>
                      {s === 'full' ? 'Full' : 'Small'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="row wrap">
              <span className="small muted">Sign from</span>
              <div className="seg mini">
                {WHEN_DEFS.map((o) => (
                  <button key={o.key} className={when === o.key ? 'active' : ''} onClick={() => setWhen(o.key)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="row wrap map-layers-foot">
            <button className="btn small ghost" onClick={() => { setLayers(ALL_ON()); setMarkSize('full'); setWhen('all'); }}>
              Show everything
            </button>
            <span className="small muted">
              {mapMode === 'heat'
                ? 'Hot zones are built from your scouting sign, weighted by type and how fresh it is. Stands and cameras still show.'
                : 'Stands, cameras, landowner pins and an open blood trail ignore the date filter.'}
            </span>
          </div>
        </div>
      )}
      <div className="map-toolbar">
        <button className={`btn small ${pick?.type === 'stand' ? 'primary' : ''}`} onClick={() => { setPick(pick?.type === 'stand' ? null : { type: 'stand' }); setDraft(null); setSpotMenu(false); }}>
          {pick?.type === 'stand' ? 'Tap the map…' : '+ Stand / blind'}
        </button>
        <button className={`btn small ${pick?.type === 'camera' ? 'primary' : ''}`} onClick={() => { setPick(pick?.type === 'camera' ? null : { type: 'camera' }); setDraft(null); setSpotMenu(false); }}>
          {pick?.type === 'camera' ? 'Tap the map…' : '📷 Camera'}
        </button>
        <button className={`btn small ${spotMenu ? 'primary' : ''}`} onClick={() => { setSpotMenu(!spotMenu); setPick(null); }}>
          + Mark spot
        </button>
        <button className="btn small" onClick={track && track.status === 'open' ? () => setTrackId(track.id) : startTrack}>
          🩸 Track a shot
        </button>
      </div>
      {spotMenu && (
        <div className="chips wrap spot-menu">
          {(settings.species === 'turkey' ? [...TURKEY_SPOTS, ...KEY_SPOTS] : [...KEY_SPOTS.slice(0, -1), ...TURKEY_SPOTS, 'other' as const]).map((k) => (
            <button key={k} className={pick?.type === 'mark' && pick.kind === k ? 'active' : ''} onClick={() => setPick({ type: 'mark', kind: k, trackId: null })}>
              {MARK_INFO[k].icon} {MARK_INFO[k].label}
            </button>
          ))}
          {pick?.type === 'mark' && !pick.trackId && <span className="small muted">Tap the map to place it.</span>}
        </div>
      )}
      {gpsErr && <p className="small error">{gpsErr}</p>}
      {mapMode === 'heat' && heatPts.length === 0 && !layersOpen && (
        <p className="small muted map-hint">🔥 Heat map is on, but there’s no scouting sign to map yet. Log sign in Scout, or switch to Icons in 🗂️ Layers.</p>
      )}
      <div className="row wrap offline-topo">
        <button
          className="btn small ghost"
          disabled={!!topoProgress || !navigator.onLine}
          onClick={async () => {
            try {
              setTopoProgress('Starting…');
              const n = await saveTopoArea(place.lat, place.lon, (d, t) => setTopoProgress(`Saving topo map… ${d}/${t}`));
              if (n === 0) throw new Error("Couldn't download the topo map. Check your signal and try again.");
              setTopoSaved({ tiles: n, at: Date.now() });
              setTopoProgress(null);
            } catch (e) {
              setTopoProgress((e as Error).message);
              setTimeout(() => setTopoProgress(null), 4000);
            }
          }}
        >
          ⬇ {topoSaved ? 'Update offline topo map' : 'Save topo map for offline'}
        </button>
        <span className="small muted">
          {topoProgress ?? (topoSaved ? `Saved ${new Date(topoSaved.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}: topo works about a mile around here with no signal.` : 'Works with no signal in the woods (about a mile around this spot).')}
        </span>
      </div>
      {rings && <p className="small muted map-hint">◎ Range rings for your {WEAPONS[ringWeapon].label.toLowerCase()}: {ringList.join(', ')} yards (yellow = your longest shot). Change it in Account → How I hunt.</p>}
      {pick?.type === 'measure' && (
        <p className="small map-hint">
          📏 {measure.length === 2 ? `${Math.round(distanceM(measure[0][0], measure[0][1], measure[1][0], measure[1][1]) * 1.09361)} yards. Tap again to start a new measurement.` : measure.length === 1 ? 'Tap the second point.' : 'Tap two points to measure the distance in yards (stand to a trail, a scrape, a shooting lane).'}
        </p>
      )}

      <div className="map-wrap">
        <div ref={el} className={`map ${adding ? 'adding' : ''}`} />
        {unplaced.length > 0 && !adding && <div className="map-cross" aria-hidden>+</div>}
        {w && (
          <div className="map-wind" aria-label={`Wind from ${compass(w.windDirDeg)} ${Math.round(w.windMph)} mph`}>
            <div className="map-wind-arrow" style={{ transform: `rotate(${(w.windDirDeg + 180) % 360}deg)` }}>
              ↑
            </div>
            <div className="map-wind-text">
              {compass(w.windDirDeg)} {Math.round(w.windMph)}
              <small>mph</small>
            </div>
          </div>
        )}
      </div>

      {hours.length > 0 && t != null && (
        <div className="map-time">
          <div className="map-time-head">
            <strong>
              {formatDay(t, tz)} {formatTime(t, tz)}
            </strong>
            {w && (
              <span className="small">
                Wind {compass(w.windDirDeg)} {Math.round(w.windMph)} mph{w.gustMph - w.windMph > 5 ? `, gusts ${Math.round(w.gustMph)}` : ''} · {Math.round(w.tempF)}°
              </span>
            )}
            {hourScore && (
              <span className="map-score" style={{ color: scoreColor(hourScore.score) }}>
                {huntability(hourScore.score)}
              </span>
            )}
          </div>
          <input type="range" min={0} max={hours.length - 1} value={Math.min(idx, hours.length - 1)} onChange={(e) => setIdx(Number(e.target.value))} aria-label="Forecast hour" />
          {turkeyMode ? (
            <p className="small muted map-legend">Wind matters for hearing gobbles and how far your calls carry, not scent.</p>
          ) : (
          <div className="small muted map-legend">
            <span><i className="sw scent" /> Scent cone, wind works</span>
            <span><i className="sw bad" /> Wrong wind</span>
            <span>- - Facing</span>
          </div>
          )}
        </div>
      )}

      {pick?.type === 'camera' && !camDraft && <p className="small map-hint">📷 Tap the map where your trail camera is. It’ll be saved to {saved?.name ?? place.name}.</p>}
      {camDraft && (
        <form
          className="card map-editor"
          onSubmit={async (e) => {
            e.preventDefault();
            await save('cameras', { ...camDraft, name: camDraft.name.trim() || 'Trail camera' });
            setCamDraft(null);
          }}
        >
          <h3>{rows.cameras.some((c) => c.id === camDraft.id) ? 'Edit camera' : 'New trail camera'}</h3>
          <input className="input" placeholder="Name, e.g. Creek Bottom Cam" value={camDraft.name} onChange={(e) => setCamDraft({ ...camDraft, name: e.target.value })} autoFocus />
          <label className="field">
            <span>Brand (so the app reads its photo date and time)</span>
            <select className="input" value={camDraft.brand ?? 'other'} onChange={(e) => setCamDraft({ ...camDraft, brand: e.target.value })}>
              {CAMERA_BRANDS.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </label>
          {stands.length > 0 && (
            <label className="field">
              <span>Hunting spot it watches (optional)</span>
              <select className="input" value={camDraft.stand_id ?? ''} onChange={(e) => setCamDraft({ ...camDraft, stand_id: e.target.value || null })}>
                <option value="">Not assigned</option>
                {myStands.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
          )}
          <input className="input" placeholder="Notes, e.g. over the mock scrape" value={camDraft.notes} onChange={(e) => setCamDraft({ ...camDraft, notes: e.target.value })} />
          <p className="small muted">Saved to {saved?.name ?? place.name}. Its photos and the deer it catches show when you hunt here. {brandById(camDraft.brand).id === 'other' && 'Pick its brand so photo timestamps read correctly.'}</p>
          <div className="row">
            <button className="btn primary">Save</button>
            <button type="button" className="btn ghost" onClick={() => setCamDraft(null)}>Cancel</button>
            {rows.cameras.some((c) => c.id === camDraft.id) && (
              <button type="button" className="btn ghost danger" onClick={async () => { await remove('cameras', camDraft.id); setCamDraft(null); }}>Delete</button>
            )}
          </div>
        </form>
      )}

      {draft && (
        <div className="card map-editor">
          <h3>{draft.isNew ? 'New stand or blind' : `Edit ${draft.name}`}</h3>
          <input className="input" placeholder="Name, e.g. Creek crossing ladder" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <div className="seg wrap">
            {(['tree', 'saddle', 'box', 'ground', 'open'] as const).map((k) => (
              <button
                key={k}
                className={standStructure(draft) === k ? 'active' : ''}
                onClick={() => setDraft({ ...draft, structure: k, kind: k === 'box' || k === 'ground' ? 'blind' : 'stand', all_around: k === 'saddle' ? true : draft.all_around })}
              >
                {STRUCTURE_ICON[k]} {STRUCTURE_LABEL[k]}
              </button>
            ))}
          </div>
          <label className="toggle">
            <input type="checkbox" checked={!!draft.all_around} onChange={(e) => setDraft({ ...draft, all_around: e.target.checked })} /> I can shoot any direction (360°)
          </label>
          <span className="small">Hunts toward (where deer come from)</span>
          <div className="dir-grid">
            {COMPASS_8.map((d) => (
              <button key={d} className={`btn small ${draft.facing === d ? 'primary' : 'ghost'}`} title={FACING_NAME[d]} onClick={() => setDraft({ ...draft, facing: d })}>
                {d}
              </button>
            ))}
          </div>
          {!draft.isNew && (
            <button className={`btn small ${pick?.type === 'aim' ? 'primary' : ''}`} onClick={() => setPick({ type: 'aim', standId: draft.id })}>
              {pick?.type === 'aim' ? 'Tap where the stand looks…' : '🎯 Aim on map'}
            </button>
          )}
          {draft.facing && <p className="small muted">Best winds: {windsForFacing(draft.facing).join(', ')}. Your scent blows behind you.</p>}
          <p className="small muted">Drag a pin on the map to move it.</p>
          <div className="row">
            <button className="btn primary" onClick={saveDraft}>
              Save
            </button>
            <button className="btn ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            {!draft.isNew && (
              <button
                className="btn ghost danger"
                onClick={async () => {
                  if (!confirm(`Delete ${draft.name}?`)) return;
                  await remove('stands', draft.id);
                  setDraft(null);
                }}
              >
                Delete
              </button>
            )}
          </div>
        </div>
      )}

      {showLines && !parcel && !pick && <p className="small muted map-hint">Property lines show when zoomed in. Tap a parcel for its details and owner record.</p>}
      {parcel && (
        <div className="card map-editor parcel-card">
          {parcel.res == null ? (
            <p className="small muted">Looking up this parcel…</p>
          ) : parcel.res.kind === 'found' ? (
            <>
              <h3>{parcel.res.parcel.address || 'Parcel'}</h3>
              <p className="small">
                {[parcel.res.parcel.acres != null ? `${parcel.res.parcel.acres.toLocaleString()} acres` : null, parcel.res.parcel.landUse || null, parcel.res.parcel.county ? `${parcel.res.parcel.county} County` : null].filter(Boolean).join(' · ')}
              </p>
              {parcel.res.parcel.appraisal != null && <p className="small muted">Appraised at ${parcel.res.parcel.appraisal.toLocaleString()}</p>}
              {parcel.res.parcel.recordUrl && (
                <a className="btn small primary" href={parcel.res.parcel.recordUrl} target="_blank" rel="noopener noreferrer">
                  Owner &amp; assessment record ↗
                </a>
              )}
              <p className="small muted">From the Tennessee Comptroller's parcel data. The assessment record lists the owner and mailing address.</p>
            </>
          ) : parcel.res.kind === 'none' && parcel.res.reason === 'not-covered' ? (
            <p className="small muted">Owner lookup is built for Tennessee. Search the county assessor’s website for the owner.</p>
          ) : parcel.res.kind === 'none' ? (
            <>
              <p className="small muted">This county keeps its own records, so the owner isn’t in the statewide data. Open its official property search (free) and look up the address or parcel:</p>
              {(() => {
                const link = assessorLink(parcel.county ?? null);
                return (
                  <a className="btn small primary" href={link.url} target="_blank" rel="noopener noreferrer">
                    {link.label} ↗
                  </a>
                );
              })()}
            </>
          ) : (
            <p className="small muted">Couldn’t reach the parcel service. Check your signal and tap again.</p>
          )}
          {(() => {
            const near = rows.marks.filter((x) => x.kind === 'landowner' && distanceM(x.lat, x.lon, parcel.lat, parcel.lon) < 400);
            return near.length > 0 && (
              <p className="small">
                Your landowner notes nearby: {near.map((x) => x.note || 'no name').join('; ')}
              </p>
            );
          })()}
          <input className="input" placeholder="Landowner name / phone (saved as a 🏠 pin)" value={ownerNote} onChange={(e) => setOwnerNote(e.target.value)} />
          <div className="row">
            <button
              className="btn small"
              disabled={!ownerNote.trim()}
              onClick={async () => {
                await save('marks', { id: newId(), place_id: saved?.id ?? null, track_id: null, kind: 'landowner', lat: Number(parcel.lat.toFixed(6)), lon: Number(parcel.lon.toFixed(6)), bearing: null, detail: parcel.res?.kind === 'found' ? parcel.res.parcel.address : '', note: ownerNote.trim(), t: new Date().toISOString() });
                setOwnerNote('');
              }}
            >
              Save landowner
            </button>
            <button
              className="btn small ghost"
              onClick={() => {
                parcelReq.current?.abort();
                outline.current?.remove();
                outline.current = null;
                setParcel(null);
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {selMark && (
        <div className="card map-editor">
          <h3>
            {MARK_INFO[selMark.kind].icon} {MARK_INFO[selMark.kind].label}
            {selMark.detail ? ` (${selMark.detail})` : ''}
          </h3>
          <p className="small muted">Marked {formatDay(Date.parse(selMark.t), tz)} {formatTime(Date.parse(selMark.t), tz)}. {locked ? 'Tap 🔓 Move in the toolbar to drag it.' : 'Drag it on the map to move it.'}</p>
          {selMark.kind === 'gobble' && (
            <>
              <span className="small">Heard the gobble toward:</span>
              <div className="dir-grid">
                {COMPASS_8.map((d) => (
                  <button key={d} className={`btn small ${selMark.bearing === DEG[d] ? 'primary' : 'ghost'}`} onClick={() => setSelMark({ ...selMark, bearing: DEG[d] })}>
                    {d}
                  </button>
                ))}
              </div>
              <p className="small muted">Mark gobbles from two different spots and the app shows where the lines cross: the likely roost.</p>
            </>
          )}
          <input className="input" placeholder={selMark.kind === 'landowner' ? 'Owner name / phone' : 'Note (e.g. fresh, big rub, hair found)'} value={selMark.note} onChange={(e) => setSelMark({ ...selMark, note: e.target.value })} />
          <div className="row">
            <button className="btn primary" onClick={async () => { await save('marks', selMark); setSelMark(null); }}>
              Save
            </button>
            <button className="btn ghost" onClick={() => setSelMark(null)}>
              Close
            </button>
            <button className="btn ghost danger" onClick={async () => { await remove('marks', selMark.id); setSelMark(null); }}>
              Delete
            </button>
          </div>
        </div>
      )}

      {track && (
        <ShotTracker
          track={track}
          marks={rows.marks}
          tz={tz}
          busy={busy}
          picking={pick?.type === 'direction' ? 'direction' : pick?.type === 'mark' && pick.trackId ? pick.kind : null}
          onPick={(k) => setPick(k === 'direction' ? { type: 'direction', trackId: track.id } : pick?.type === 'mark' && pick.kind === k ? null : { type: 'mark', kind: k, trackId: track.id })}
          onGps={(k, d) => markHere(k, d)}
          onRunDir={setRunDir}
          onUpdate={(t2) => save('tracks', t2)}
          onClose={() => { setTrackId(null); setPick(null); }}
          onDelete={deleteTrack}
        />
      )}
      {!track && rows.tracks.length > 0 && (
        <div className="card">
          <h3>Past shots</h3>
          {[...rows.tracks].sort((a, b) => b.shot_at.localeCompare(a.shot_at)).slice(0, 8).map((x) => (
            <div key={x.id} className="list-row">
              <span>
                {x.status === 'recovered' ? '🦌' : x.status === 'lost' ? '✗' : '🩸'} {x.name}
              </span>
              <button className="btn small" onClick={() => setTrackId(x.id)}>
                Open
              </button>
            </div>
          ))}
        </div>
      )}

      {stands.length === 0 && !draft && <p className="small muted">Tap <strong>+ Stand / blind</strong>, then tap the map where it is. Set the direction it faces to see when the wind works.</p>}
      {myStands.length > 0 && (
        <div className="card my-stands">
          <h3>Stands & blinds at {saved?.name ?? place.name}</h3>
          {pick?.type === 'place' && <p className="small warn-text">Tap the map where {rows.stands.find((x) => x.id === pick.standId)?.name} is.</p>}
          {pick?.type === 'aim' && <p className="small warn-text">Tap the spot {rows.stands.find((x) => x.id === pick.standId)?.name} looks toward.</p>}
          {myStands.map((st) => {
            const placed = st.lat != null && st.lon != null;
            const ok = placed && !turkeyMode ? standWindOk(st, windDeg) : null;
            return (
              <div key={st.id} className="my-stand">
                <div className="my-stand-head">
                  <span>
                    {STRUCTURE_ICON[standStructure(st)]} <strong>{st.name}</strong>{' '}
                    {!placed ? <span className="small warn-text">not on map</span> : ok == null ? null : ok ? <span className="small ok-text">✓ wind works</span> : <span className="small warn-text">✗ wrong wind</span>}
                    {occupied.has(st.id) && <span className="pill partner">🔴 Partner here</span>}
                  </span>
                  <span className="row">
                    {placed ? (
                      <>
                        <button className="btn small ghost" onClick={() => showStand(st)}>
                          Show
                        </button>
                        <button className={`btn small ${pick?.type === 'place' && pick.standId === st.id ? 'primary' : ''}`} onClick={() => tapFor({ type: 'place', standId: st.id })}>
                          Move
                        </button>
                      </>
                    ) : (
                      <button className={`btn small ${pick?.type === 'place' && pick.standId === st.id ? 'primary' : 'primary-outline'}`} onClick={() => tapFor({ type: 'place', standId: st.id })}>
                        📍 Drop on map
                      </button>
                    )}
                  </span>
                </div>
                <div className="my-stand-dir">
                  <span className="small muted">Hunts toward</span>
                  <div className="dir-grid">
                    {COMPASS_8.map((d) => (
                      <button key={d} className={`btn small ${st.facing === d ? 'primary' : 'ghost'}`} title={FACING_NAME[d]} onClick={() => setFacing(st, d)}>
                        {d}
                      </button>
                    ))}
                  </div>
                  {placed && (
                    <button className={`btn small ghost aim-btn ${pick?.type === 'aim' && pick.standId === st.id ? 'primary' : ''}`} onClick={() => tapFor({ type: 'aim', standId: st.id })}>
                      🎯 Aim on map
                    </button>
                  )}
                  {st.facing && <span className="small muted">Best winds {windsForFacing(st.facing).join(', ')}</span>}
                </div>
              </div>
            );
          })}
          {unplaced.length > 0 && (
            <p className="small muted">
              Or move the map so the + crosshair is on the spot and{' '}
              {unplaced.map((st, i) => (
                <span key={st.id}>
                  {i > 0 ? ', ' : ''}
                  <button className="link" onClick={() => placeOnMap(st)}>
                    place {st.name} there
                  </button>
                </span>
              ))}
              .
            </p>
          )}
        </div>
      )}
    </section>
  );
}
