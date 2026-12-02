// Regional map: rut activity (or gobbling in turkey mode) across the country by location, with a
// date slider to watch it move through the season, and public hunting land (TWRA in Tennessee,
// USGS PAD-US elsewhere).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import statesUrl from '../assets/us-states.json?url';
import { HUNT_CLASS, publicLandAt, type PublicUnit } from '../lib/publicLand';
import { publicLandLayer } from '../lib/publicLandLayer';
import { inTnBounds, TWRA_LAYERS, TWRA_LICENSE_URL, TWRA_MAP_URL, unitsAt, type TwraUnit } from '../lib/twraLands';
import { twraLayer, type TwraLayerHandle } from '../lib/twraLayer';
import { rutCalendar, rutForLocation } from '../lib/rut';
import { buildGrid, GOBBLE_PHASES, GRID_BOUNDS, indexStates, mmddToDoy, paintGrid, phaseFor, RUT_PHASES, seasonRange, stateAt, type ActivityGrid, type StatesGeo } from '../lib/rutMap';
import { peakGobbleDayOfYear } from '../lib/season';
import { DAY } from '../lib/time';

type Basemap = 'topo' | 'satellite';
const TILES: Record<Basemap, { url: string; attribution: string; maxNativeZoom: number }> = {
  topo: { url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}', attribution: 'USGS The National Map', maxNativeZoom: 16 },
  satellite: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attribution: 'Imagery © Esri, Maxar, Earthstar Geographics', maxNativeZoom: 19 },
};

const fmt = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' });
const css = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const noonUtc = (t: number) => {
  const d = new Date(t);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12);
};

interface Tapped {
  lat: number;
  lon: number;
  state: { code: string; name: string } | null;
  land: PublicUnit[] | null;
  /** Tennessee: what TWRA maps here */
  twra: TwraUnit[] | null;
  landError: string | null;
  loadingLand: boolean;
}

export function RegionMap({ place, species }: { place: { lat: number; lon: number; name: string }; species: 'deer' | 'turkey' }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const overlay = useRef<L.ImageOverlay | null>(null);
  const land = useRef<L.TileLayer | null>(null);
  const twra = useRef<TwraLayerHandle | null>(null);
  const [twraStatus, setTwraStatus] = useState<'loading' | 'ready' | 'error' | null>(null);
  const inTn = inTnBounds(place.lat, place.lon);
  const tapMarker = useRef<L.CircleMarker | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  const today = noonUtc(Date.now());
  const range = useMemo(() => seasonRange(species, today), [species, today]);
  const inSeason = today >= range.start && today <= range.end;
  const [date, setDate] = useState(() => (inSeason ? today : range.start));
  const [showActivity, setShowActivity] = useState(true);
  const [showLand, setShowLand] = useState(true);
  const [basemap, setBasemap] = useState<Basemap>('topo');
  const [zoom, setZoom] = useState(7);
  const [playing, setPlaying] = useState(false);
  const [geo, setGeo] = useState<ReturnType<typeof indexStates> | null>(null);
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const grid = useMemo<ActivityGrid | null>(() => (geo ? buildGrid(geo, species) : null), [geo, species]);
  const phases = species === 'deer' ? RUT_PHASES : GOBBLE_PHASES;

  // Reset the date when switching deer/turkey.
  useEffect(() => {
    setDate(inSeason ? today : range.start);
    setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [species]);

  // State outlines (bundled with the app, so the rut layer works offline).
  useEffect(() => {
    let live = true;
    fetch(statesUrl)
      .then((r) => r.json())
      .then((g: StatesGeo) => {
        if (!live) return;
        setGeo(indexStates(g));
        if (map.current) L.geoJSON(g as never, { style: { color: '#e9e6de', weight: 1, opacity: 0.55, fill: false }, interactive: false }).addTo(map.current);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Map
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, minZoom: 4, maxBounds: [[15, -135], [55, -55]] }).setView([place.lat, place.lon], 7);
    map.current = m;
    // Layer order: basemap < rut/gobbling colors < public land < state lines and markers.
    m.createPane('activity').style.zIndex = '250';
    m.createPane('land').style.zIndex = '300';
    L.circleMarker([place.lat, place.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#e8662a', fillOpacity: 1 }).bindTooltip(place.name).addTo(m);
    m.on('zoomend', () => setZoom(m.getZoom()));
    m.on('click', (e: L.LeafletMouseEvent) => onTap.current(e.latlng.lat, e.latlng.lng));
    setTimeout(() => m.invalidateSize(), 50);
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    tiles.current?.remove();
    const t = TILES[basemap];
    tiles.current = L.tileLayer(t.url, { attribution: t.attribution, maxNativeZoom: t.maxNativeZoom, maxZoom: 20 }).addTo(m);
    tiles.current.bringToBack();
  }, [basemap]);

  // Activity overlay, repainted for the selected date.
  useEffect(() => {
    const m = map.current;
    if (!m || !grid) return;
    if (!showActivity) {
      overlay.current?.remove();
      overlay.current = null;
      return;
    }
    const c = (canvas.current ??= document.createElement('canvas'));
    c.width = grid.w;
    c.height = grid.h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(paintGrid(grid, species, date), grid.w, grid.h), 0, 0);
    const url = c.toDataURL();
    const b = GRID_BOUNDS;
    if (overlay.current) overlay.current.setUrl(url);
    else overlay.current = L.imageOverlay(url, [[b.south, b.west], [b.north, b.east]], { opacity: 0.75, interactive: false, className: 'activity-overlay', pane: 'activity' }).addTo(m);
  }, [grid, date, showActivity, species]);

  // Strong color zoomed out; a light tint up close so public land and the topo read clearly.
  useEffect(() => {
    overlay.current?.setOpacity(zoom <= 6 ? 0.75 : zoom <= 8 ? 0.45 : 0.25);
  }, [zoom, grid, showActivity, date]);

  // Public land
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (showLand && !land.current) {
      land.current = publicLandLayer('land').addTo(m);
      // Tennessee: TWRA's own map of lands open to hunting.
      setTwraStatus('loading');
      twra.current = twraLayer(m, { pane: 'land', onStatus: setTwraStatus });
      twra.current.layer.addTo(m);
    }
    if (!showLand && land.current) {
      land.current.remove();
      land.current = null;
      twra.current?.layer.remove();
      twra.current = null;
      setTwraStatus(null);
    }
  }, [showLand]);

  // Play the season forward a few days at a time.
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setDate((d) => {
        const next = d + 3 * DAY;
        if (next > range.end) {
          setPlaying(false);
          return range.end;
        }
        return next;
      });
    }, 220);
    return () => clearInterval(id);
  }, [playing, range.end]);

  // Tap anywhere: rut or gobbling details there, plus the public land under your finger.
  const abort = useRef<AbortController | null>(null);
  const onTap = useRef<(lat: number, lon: number) => void>(() => {});
  onTap.current = (lat, lon) => {
    const state = geo ? stateAt(geo, lat, lon) : null;
    tapMarker.current?.remove();
    if (map.current) tapMarker.current = L.circleMarker([lat, lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#1b1e1c', fillOpacity: 1 }).addTo(map.current);
    const wantLand = showLand && (map.current?.getZoom() ?? 0) >= 7;
    abort.current?.abort();
    // Tennessee: answer from TWRA's map (already on the phone, works offline).
    if (showLand && (state?.code === 'TN' || (!state && inTnBounds(lat, lon)))) {
      const units = twra.current ? unitsAt(twra.current.data(), lat, lon) : [];
      const ready = twra.current?.status() === 'ready';
      setTapped({ lat, lon, state, land: null, twra: units, landError: ready || units.length ? null : 'TWRA’s map is still loading. Tap again in a moment.', loadingLand: false });
      return;
    }
    setTapped({ lat, lon, state, land: null, twra: null, landError: null, loadingLand: wantLand });
    if (!wantLand) return;
    const ac = new AbortController();
    abort.current = ac;
    publicLandAt(lat, lon, ac.signal)
      .then((units) => setTapped((t) => (t && t.lat === lat ? { ...t, land: units, loadingLand: false } : t)))
      .catch((e) => {
        if ((e as Error).name === 'AbortError') return;
        setTapped((t) => (t && t.lat === lat ? { ...t, landError: navigator.onLine ? 'Couldn’t look up public land here.' : 'No signal: public land needs service.', loadingLand: false } : t));
      });
  };

  const days = Math.round((range.end - range.start) / DAY);
  const dayIndex = Math.round((date - range.start) / DAY);

  return (
    <section className="region-map">
      <div className="map-toolbar wrap">
        <div className="chip-toggles">
          <button className={`chip-toggle ${showActivity ? 'on' : ''}`} onClick={() => setShowActivity(!showActivity)}>
            {species === 'deer' ? 'Rut activity' : 'Gobbling'}
          </button>
          <button className={`chip-toggle ${showLand ? 'on' : ''}`} onClick={() => setShowLand(!showLand)}>
            Public land
          </button>
        </div>
        <div className="seg mini">
          {(['topo', 'satellite'] as const).map((b) => (
            <button key={b} className={basemap === b ? 'active' : ''} onClick={() => setBasemap(b)}>
              {b === 'topo' ? 'Topo' : 'Satellite'}
            </button>
          ))}
        </div>
      </div>

      <div className="map-wrap">
        <div ref={el} className="map region" />
        {showLand && zoom < 7 && <div className="map-hint">Zoom in to see public land</div>}
      </div>

      {showActivity && (
        <div className="card region-time">
          <div className="region-time-head">
            <strong>{fmt(date)}</strong>
            {Math.abs(date - today) < DAY / 2 && <span className="pill">Today</span>}
            <span className="grow" />
            <button className="btn small ghost" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play the season'}>
              {playing ? '❚❚ Pause' : '▶ Play'}
            </button>
            {inSeason && Math.abs(date - today) >= DAY / 2 && (
              <button className="btn small ghost" onClick={() => setDate(today)}>
                Today
              </button>
            )}
          </div>
          <input
            type="range"
            className="range"
            min={0}
            max={days}
            value={dayIndex}
            onChange={(e) => {
              setPlaying(false);
              setDate(range.start + Number(e.target.value) * DAY);
            }}
            aria-label="Date"
          />
          <div className="region-time-ends small muted">
            <span>{fmt(range.start)}</span>
            <span>{fmt(range.end)}</span>
          </div>
          <div className="legend">
            {phases.map((p) => (
              <span key={p.key} className="legend-item small">
                <i style={{ background: css(p.color) }} /> {p.name}
              </span>
            ))}
          </div>
          <p className="small muted">
            {species === 'deer'
              ? 'From average peak-breeding dates by state and region (state agency studies where available). Local timing varies a week or so each way.'
              : 'Estimated from latitude: gobbling peaks earlier in the South. Local timing varies with weather.'}
          </p>
        </div>
      )}

      {showLand && inTn && (
        <div className="legend land-legend">
          {(['hunt', 'quota', 'safety', 'private', 'bear'] as const).map((k) => (
            <span key={k} className="legend-item small">
              <i className={k === 'quota' || k === 'bear' ? 'dashed' : ''} style={{ background: TWRA_LAYERS[k].color }} /> {TWRA_LAYERS[k].label}
            </span>
          ))}
          {twraStatus === 'loading' && <span className="small muted">Loading TWRA’s map…</span>}
          {twraStatus === 'error' && <span className="small warn-text">Couldn’t reach TWRA’s map. Check your signal.</span>}
        </div>
      )}
      {showLand && !inTn && (
        <div className="legend land-legend">
          {(['wma', 'open', 'check'] as const).map((k) => (
            <span key={k} className="legend-item small">
              <i className={k === 'check' ? 'dashed' : ''} style={{ background: css(HUNT_CLASS[k].color) }} /> {HUNT_CLASS[k].label}
            </span>
          ))}
        </div>
      )}

      {tapped ? <TapCard t={tapped} species={species} date={date} onClose={() => setTapped(null)} /> : <p className="small muted">Tap anywhere on the map for its rut timing{showLand ? ' and the public land there' : ''}.</p>}
      {showLand && inTn && (
        <p className="small muted">
          Tennessee public hunting land comes straight from TWRA’s{' '}
          <a href={TWRA_MAP_URL} target="_blank" rel="noreferrer">
            Lands Open For Hunting
          </a>{' '}
          map: WMAs, public hunting areas and other lands open to hunting, quota-only areas, safety zones and private inholdings. It’s saved on your phone for use with no signal; zoom in for exact boundaries. Seasons and area rules change every year, so check the area’s regulations in the TWRA Hunting Guide before you go.
        </p>
      )}
      {showLand && !inTn && (
        <p className="small muted">
          Only public land where hunting is allowed is shown: state WMAs and game lands, national forests and BLM land, and land open to hunting on some areas (refuges, Corps of Engineers, TVA, military, state forests). Parks, preserves, private land and closed areas are left off. From the USGS Protected Areas Database (PAD-US 4.1). Boundaries, seasons and rules change, so always confirm with the managing agency and your state regulations before you hunt.
        </p>
      )}
    </section>
  );
}

function TapCard({ t, species, date, onClose }: { t: Tapped; species: 'deer' | 'turkey'; date: number; onClose: () => void }) {
  const rut = species === 'deer' && t.state ? rutForLocation(t.lat, t.lon, t.state.code) : null;
  const peakDoy = rut ? mmddToDoy(rut.peak) : peakGobbleDayOfYear(t.lat);
  const phase = t.state ? phaseFor(species, peakDoy, date) : null;
  const cal = rut ? rutCalendar(rut.peak, date) : null;
  const peakDate = cal?.find((c) => c.key === 'peak');
  return (
    <div className="card tap-card">
      <div className="section-head tight">
        <h3>{t.state ? (rut ? rut.region : t.state.name) : 'Outside the lower 48'}</h3>
        <button className="btn small ghost" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      {t.state && (
        <dl className="cond-grid">
          <dt>{fmt(date)}</dt>
          <dd>
            <strong>{phase ? phase.name : species === 'deer' ? 'Outside the rut' : 'Outside spring gobbling'}</strong>
          </dd>
          {species === 'deer' && rut && (
            <>
              <dt>Peak breeding</dt>
              <dd>{peakDate ? `${fmt(peakDate.start + 2 * DAY)} (average)` : rut.peak}</dd>
              <dt>Seeking & chasing</dt>
              <dd>{cal ? `${fmt(cal[1].start)} – ${fmt(cal[1].end)}` : ''}</dd>
              <dt>Source</dt>
              <dd className="small muted">{rut.source}</dd>
            </>
          )}
          {species === 'turkey' && (
            <>
              <dt>Peak gobbling</dt>
              <dd>around {fmt(Date.UTC(2026, 0, 1, 12) + (peakDoy - 1) * DAY)} (estimate)</dd>
            </>
          )}
        </dl>
      )}
      {rut?.note && <p className="small muted">{rut.note}</p>}
      {t.loadingLand && <p className="small muted">Checking public land…</p>}
      {t.landError && <p className="small warn-text">{t.landError}</p>}
      {t.twra && t.twra.length === 0 && !t.landError && <p className="small muted">Not on TWRA’s map of lands open to hunting. Treat it as private: hunt only with the landowner’s permission.</p>}
      {t.twra?.map((u) => (
        <div key={`${u.kind}-${u.name}`} className={`land-unit twra-${u.kind}`}>
          <div>
            <i className="swatch" style={{ background: TWRA_LAYERS[u.kind].color }} />
            <strong>{u.name}</strong>
          </div>
          <div className="small muted">{[u.type, u.manager, u.acres ? `${u.acres.toLocaleString()} acres` : null, u.region ? `TWRA Region ${u.region}` : null].filter(Boolean).join(' · ')}</div>
          <div className="small">
            <strong>{TWRA_LAYERS[u.kind].label}.</strong> {u.advice}
          </div>
          {(u.kind === 'hunt' || u.kind === 'quota') && (
            <div className="small land-links">
              {u.link && (
                <a href={u.link} target="_blank" rel="noreferrer">
                  TWRA area page
                </a>
              )}
              <a href={TWRA_LICENSE_URL} target="_blank" rel="noreferrer">
                Buy a license
              </a>
            </div>
          )}
        </div>
      ))}
      {t.land && t.land.length === 0 && <p className="small muted">No public land recorded here. Treat it as private: hunt only with the landowner’s permission.</p>}
      {t.land?.map((u) => (
        <div key={u.name} className={`land-unit hunt-${u.hunt}`}>
          <div>
            <i className="swatch" style={{ background: css(HUNT_CLASS[u.hunt].color) }} />
            <strong>{u.name}</strong>
          </div>
          <div className="small muted">{[u.designation, u.manager || u.managerType, u.acres ? `${u.acres.toLocaleString()} acres` : null].filter(Boolean).join(' · ')}</div>
          <div className="small">
            <strong>{HUNT_CLASS[u.hunt].label}.</strong> {u.advice}
          </div>
        </div>
      ))}
    </div>
  );
}
