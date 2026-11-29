import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data/store';
import { newId, type Stand } from '../lib/data/types';
import type { DayForecast } from '../lib/forecast';
import { destination, wedge } from '../lib/geo';
import { getDevicePosition, type Place } from '../lib/location';
import { placeKey } from '../lib/placeWeather';
import { scentCone } from '../lib/scentCoach';
import { huntability } from '../lib/scoring';
import { formatDay, formatTime, HOUR } from '../lib/time';
import { compass, compass8, COMPASS_8, type Compass8, type HourWeather } from '../lib/weather';
import { FACING_NAME, windsForFacing } from '../lib/wind';
import { scoreColor } from './ui';

type Basemap = 'satellite' | 'topo';
const DEG: Record<Compass8, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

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

interface Draft {
  id: string;
  lat: number;
  lon: number;
  name: string;
  kind: 'stand' | 'blind';
  facing: Compass8 | null;
  isNew: boolean;
}

/** Wind works for a stand when it blows from the direction the stand faces (±45°). */
export function standWindOk(s: Pick<Stand, 'winds' | 'facing'>, windDeg: number | null): boolean | null {
  if (windDeg == null) return null;
  const winds = s.winds.length ? s.winds : s.facing ? windsForFacing(s.facing) : [];
  if (!winds.length) return null;
  return winds.includes(compass8(windDeg));
}

function standIcon(s: { kind: 'stand' | 'blind'; name: string }, ok: boolean | null, selected: boolean) {
  const cls = ok == null ? 'unknown' : ok ? 'ok' : 'bad';
  return L.divIcon({
    className: '',
    html: `<div class="map-pin ${cls} ${selected ? 'sel' : ''}"><span>${s.kind === 'blind' ? '⛺' : '🪜'}</span></div><div class="map-pin-label">${s.name.replace(/[<>&"]/g, '')}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

/** Satellite / topo map of the hunting spot: wind and scent cones by hour, and stands you can drop, drag and edit. */
export function MapView({ days, wx, tz, place }: { days: DayForecast[]; wx: Map<number, HourWeather>; tz: string; place: Place }) {
  const { rows, save, remove } = useData();
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const addingRef = useRef(false);
  const [basemap, setBasemap] = useState<Basemap>('satellite');
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gpsErr, setGpsErr] = useState<string | null>(null);
  addingRef.current = adding;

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
  const stands = rows.stands.filter((s) => s.lat != null && s.lon != null);
  const unplaced = rows.stands.filter((s) => s.lat == null || s.lon == null);
  const cameras = rows.cameras.filter((c) => c.lat != null && c.lon != null);

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([place.lat, place.lon], 16);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    meLayer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (!addingRef.current) return;
      setDraft({ id: newId(), lat: e.latlng.lat, lon: e.latlng.lng, name: '', kind: 'stand', facing: null, isNew: true });
      setAdding(false);
    });
    setTimeout(() => m.invalidateSize(), 50);
    return () => {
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
    tiles.current = L.tileLayer(tdef.url, { attribution: tdef.attribution, maxNativeZoom: tdef.maxNativeZoom, maxZoom: 20 }).addTo(m);
  }, [basemap]);

  // Stands, scent cones, facing lines and cameras for the selected hour.
  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    const cone = w ? scentCone(w.windDirDeg, w.windMph, w.gustMph) : null;
    for (const s of stands) {
      const ok = standWindOk(s, windDeg);
      const sel = draft?.id === s.id;
      if (cone && windDeg != null)
        L.polygon(wedge(s.lat!, s.lon!, cone.bearing, cone.half, cone.meters), { color: ok === false ? '#e85c46' : '#e8893a', weight: 1, fillOpacity: ok === false ? 0.35 : 0.2, interactive: false }).addTo(g);
      if (s.facing) L.polyline([[s.lat!, s.lon!], destination(s.lat!, s.lon!, DEG[s.facing], 70)], { color: '#ffffff', weight: 2, dashArray: '4 4', interactive: false }).addTo(g);
      const mk = L.marker([s.lat!, s.lon!], { icon: standIcon(s, ok, sel), draggable: true, title: s.name }).addTo(g);
      mk.on('click', () => setDraft({ id: s.id, lat: s.lat!, lon: s.lon!, name: s.name, kind: s.kind, facing: s.facing ?? null, isNew: false }));
      mk.on('dragend', () => {
        const p = mk.getLatLng();
        save('stands', { ...s, lat: Number(p.lat.toFixed(6)), lon: Number(p.lng.toFixed(6)) });
      });
    }
    for (const c of cameras)
      L.marker([c.lat!, c.lon!], {
        icon: L.divIcon({ className: '', html: `<div class="map-cam" title="${c.name.replace(/[<>&"]/g, '')}">📷</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }),
        interactive: false,
      }).addTo(g);
    if (draft?.isNew) {
      if (cone && windDeg != null) L.polygon(wedge(draft.lat, draft.lon, cone.bearing, cone.half, cone.meters), { color: '#6fb3ff', weight: 1, fillOpacity: 0.2, interactive: false }).addTo(g);
      L.marker([draft.lat, draft.lon], { icon: standIcon({ kind: draft.kind, name: draft.name || 'New' }, draft.facing && windDeg != null ? windsForFacing(draft.facing).includes(compass8(windDeg)) : null, true) }).addTo(g);
    }
  }, [stands, cameras, w, windDeg, draft, save]);

  const saveDraft = async () => {
    if (!draft) return;
    const existing = rows.stands.find((s) => s.id === draft.id);
    const facing = draft.facing;
    const stand: Stand = {
      ...(existing ?? { place_id: saved?.id ?? null, notes: '', winds: [] }),
      id: draft.id,
      name: draft.name.trim() || (draft.kind === 'blind' ? 'New blind' : 'New stand'),
      kind: draft.kind,
      lat: Number(draft.lat.toFixed(6)),
      lon: Number(draft.lon.toFixed(6)),
      facing,
      winds: facing ? windsForFacing(facing) : existing?.winds ?? [],
    } as Stand;
    await save('stands', stand);
    setDraft(null);
  };

  const placeOnMap = (s: Stand) => {
    const c = map.current?.getCenter();
    if (!c) return;
    save('stands', { ...s, lat: Number(c.lat.toFixed(6)), lon: Number(c.lng.toFixed(6)) });
  };

  const locate = async () => {
    setGpsErr(null);
    try {
      const p = await getDevicePosition();
      map.current?.setView([p.lat, p.lon], Math.max(map.current.getZoom(), 17));
      meLayer.current?.clearLayers();
      if (meLayer.current) L.circleMarker([p.lat, p.lon], { radius: 8, color: '#fff', weight: 2, fillColor: '#2f80ed', fillOpacity: 1 }).addTo(meLayer.current);
    } catch (e) {
      setGpsErr((e as Error).message);
    }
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
        <button className="btn small ghost" onClick={locate} title="Show my location">
          📍
        </button>
        <button className={`btn small ${adding ? 'primary' : ''}`} onClick={() => { setAdding(!adding); setDraft(null); }}>
          {adding ? 'Tap the map…' : '+ Stand / blind'}
        </button>
      </div>
      {gpsErr && <p className="small error">{gpsErr}</p>}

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
          <div className="small muted map-legend">
            <span><i className="sw scent" /> Scent cone, wind works</span>
            <span><i className="sw bad" /> Wrong wind</span>
            <span>- - Facing</span>
          </div>
        </div>
      )}

      {draft && (
        <div className="card map-editor">
          <h3>{draft.isNew ? 'New stand or blind' : `Edit ${draft.name}`}</h3>
          <input className="input" placeholder="Name, e.g. Creek crossing ladder" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <div className="seg">
            {(['stand', 'blind'] as const).map((k) => (
              <button key={k} className={draft.kind === k ? 'active' : ''} onClick={() => setDraft({ ...draft, kind: k })}>
                {k === 'stand' ? '🪜 Tree stand' : '⛺ Ground blind'}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Faces (where deer come from)</span>
            <select className="input" value={draft.facing ?? ''} onChange={(e) => setDraft({ ...draft, facing: (e.target.value || null) as Compass8 | null })}>
              <option value="">Not set</option>
              {COMPASS_8.map((d) => (
                <option key={d} value={d}>
                  {FACING_NAME[d]}
                </option>
              ))}
            </select>
          </label>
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

      {stands.length === 0 && !draft && <p className="small muted">Tap <strong>+ Stand / blind</strong>, then tap the map where it is. Set the direction it faces to see when the wind works.</p>}
      {unplaced.length > 0 && (
        <div className="card">
          <h3>Stands not on the map yet</h3>
          <p className="small muted">Move the map so the crosshair is on the spot, then tap Place here.</p>
          {unplaced.map((s) => (
            <div key={s.id} className="list-row">
              <span>{s.kind === 'blind' ? '⛺' : '🪜'} {s.name}</span>
              <button className="btn small" onClick={() => placeOnMap(s)}>
                Place here
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
