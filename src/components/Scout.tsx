// Scout: walk the property, tap what you find (sign, food, timber, water, terrain) and it's dropped
// at your GPS spot. The best places to hunt are worked out from everything you've logged.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data/store';
import { newId, type Mark, type MarkKind, type SavedPlace, type Stand } from '../lib/data/types';
import { bearingDeg, distanceM, formatDistance } from '../lib/geo';
import { addLocateControl } from '../lib/locateControl';
import { getPrecisePosition, type Place } from '../lib/location';
import { DETAILS, GROUP_LABEL, recommend, SCOUT_KINDS, SCOUT_TIPS, scoutGroupOf, setScoutLabels, type ScoutGroup, type ScoutPick, type Species } from '../lib/scouting';
import { MARK_INFO } from '../lib/tracking';
import { FIELD_KEYS } from '../lib/fieldGuide';
import { FieldGuide } from './FieldGuide';
import { compass8 } from '../lib/weather';

setScoutLabels(Object.fromEntries(Object.entries(MARK_INFO).map(([k, v]) => [k, v.label])));

const SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const esc = (x: string) => x.replace(/[<>&"]/g, '');
const GROUPS: ScoutGroup[] = ['sign', 'food', 'cover', 'terrain', 'water'];

function markIcon(m: Mark) {
  const info = MARK_INFO[m.kind];
  return L.divIcon({ className: '', html: `<div class="map-mark spot ${m.kind}" title="${esc(info.label)}">${info.icon}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] });
}
function pickIcon(rank: number) {
  return L.divIcon({ className: '', html: `<div class="scout-pick${rank === 0 ? ' best' : ''}">${rank === 0 ? '★' : rank + 1}</div>`, iconSize: [32, 32], iconAnchor: [16, 16] });
}

export function Scout({ place, savedPlace, species }: { place: Place; savedPlace?: SavedPlace; species: Species }) {
  const { rows, save, remove } = useData();
  const [busy, setBusy] = useState<MarkKind | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [last, setLast] = useState<Mark | null>(null);
  const [tapKind, setTapKind] = useState<MarkKind | null>(null);
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [savedStand, setSavedStand] = useState<string | null>(null);
  const [guide, setGuide] = useState<{ group?: ScoutGroup } | null>(null);
  const tapDetail = useRef<string | null>(null);
  const placeId = savedPlace?.id ?? null;

  // This property's finds: marks on the saved place, or (unsaved spot) unattached marks nearby.
  const finds = useMemo(
    () =>
      rows.marks
        .filter((m) => !m.track_id && scoutGroupOf(species, m.kind))
        .filter((m) => (placeId ? m.place_id === placeId : !m.place_id && distanceM(place.lat, place.lon, m.lat, m.lon) < 8000))
        .sort((a, b) => b.t.localeCompare(a.t)),
    [rows.marks, species, placeId, place.lat, place.lon],
  );
  const picks = useMemo(() => recommend(species, finds), [species, finds]);

  const addAt = async (kind: MarkKind, lat: number, lon: number, detail: string | null = null) => {
    const m: Mark = { id: newId(), place_id: placeId, track_id: null, kind, lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)), bearing: null, detail, note: '', t: new Date().toISOString() };
    await save('marks', m);
    setLast(m);
  };

  const log = async (kind: MarkKind, detail: string | null = null) => {
    setErr(null);
    setBusy(kind);
    try {
      const p = await getPrecisePosition();
      setMe({ lat: p.lat, lon: p.lon });
      await addAt(kind, p.lat, p.lon, detail);
      if (p.accuracy > 60) setErr(`GPS is rough here (±${Math.round(p.accuracy)} m). If the mark looks off, delete it below and tap the map instead.`);
    } catch (e) {
      setErr(`${(e as Error).message} Tap the map to place it.`);
      tapDetail.current = detail;
      setTapKind(kind);
    } finally {
      setBusy(null);
    }
  };

  // ---- map
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const tapRef = useRef<(lat: number, lon: number) => void>(() => {});
  tapRef.current = (lat, lon) => {
    if (!tapKind) return;
    void addAt(tapKind, lat, lon, tapDetail.current);
    tapDetail.current = null;
    setTapKind(null);
    setErr(null);
  };
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: true }).setView([place.lat, place.lon], 15);
    L.tileLayer(SAT, { attribution: 'Imagery © Esri, Maxar', maxNativeZoom: 19, maxZoom: 20 }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => tapRef.current(e.latlng.lat, e.latlng.lng));
    const stop = addLocateControl(m, { zoom: 16, onFirstFix: (f) => setMe({ lat: f.lat, lon: f.lon }), onError: setErr });
    map.current = m;
    setTimeout(() => m.invalidateSize(), 50);
    return () => {
      stop();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    map.current?.setView([place.lat, place.lon], map.current.getZoom());
  }, [place.lat, place.lon]);
  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const f of finds) {
      L.marker([f.lat, f.lon], { icon: markIcon(f), title: MARK_INFO[f.kind].label })
        .bindPopup(`<strong>${MARK_INFO[f.kind].icon} ${esc(MARK_INFO[f.kind].label)}</strong>${f.detail ? `<br>${esc(f.detail)}` : ''}${f.note ? `<br>${esc(f.note)}` : ''}<br><span class="muted">${new Date(f.t).toLocaleDateString()}</span>`)
        .addTo(g);
    }
    picks.forEach((p, i) => {
      L.circle([p.lat, p.lon], { radius: species === 'deer' ? 60 : 90, color: i === 0 ? '#ffb020' : '#e0e0e0', weight: 2, fillOpacity: 0.08, interactive: false }).addTo(g);
      L.marker([p.lat, p.lon], { icon: pickIcon(i), zIndexOffset: 1000, title: i === 0 ? 'Best spot to hunt' : `Option ${i + 1}` }).addTo(g);
    });
    // Keep every find and pick in view as you log.
    const pts = [...finds, ...picks].map((p) => L.latLng(p.lat, p.lon));
    if (pts.length > 1) map.current?.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 18 });
    else if (pts.length === 1) map.current?.setView(pts[0], Math.max(16, map.current.getZoom()));
  }, [finds, picks, species]);
  const showOnMap = (p: { lat: number; lon: number }) => {
    map.current?.setView([p.lat, p.lon], Math.max(17, map.current.getZoom()));
    el.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const saveStand = async (p: ScoutPick, i: number) => {
    // Stands belong to a property: save this one first if it isn't saved yet.
    let standPlace = placeId;
    if (!standPlace) {
      const np = { id: newId(), name: place.name, lat: place.lat, lon: place.lon, is_primary: rows.places.length === 0 };
      await save('places', np);
      standPlace = np.id;
    }
    const stand: Stand = {
      id: newId(),
      place_id: standPlace,
      name: `Scouted ${species === 'turkey' ? 'setup' : 'stand'} ${i + 1}`,
      kind: species === 'turkey' ? 'blind' : 'stand',
      structure: species === 'turkey' ? 'ground' : 'tree',
      lat: Number(p.lat.toFixed(6)),
      lon: Number(p.lon.toFixed(6)),
      facing: p.facing,
      winds: p.winds,
      notes: p.reasons.join('. '),
    };
    await save('stands', stand);
    setSavedStand(stand.id);
  };

  const counts = useMemo(() => {
    const c = new Map<ScoutGroup, number>();
    for (const f of finds) {
      const g = scoutGroupOf(species, f.kind)!;
      c.set(g, (c.get(g) ?? 0) + 1);
    }
    return c;
  }, [finds, species]);

  return (
    <div className="scout">
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Scouting {savedPlace?.name ?? place.name}</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Walk the property and tap what you find. It's marked where you're standing{species === 'deer' ? ', and the best stand spots update as you go.' : ', and the best setups update as you go.'} Works without signal; it syncs later.
        </p>
        {!savedPlace && <p className="small" style={{ marginBottom: 0 }}>Tip: save this place first (Forecast → place menu) to keep scouting for each property separate.</p>}
      </section>

      <button className="btn guide-open" onClick={() => setGuide({})}>
        🔎 Not sure what it is? <span className="muted small">Oaks, trees, rubs, tracks, droppings…</span>
      </button>
      {guide && <FieldGuide species={species} group={guide.group} onLog={(k, d) => void log(k, d)} onClose={() => setGuide(null)} />}

      {err && <div className="banner warn">{err}</div>}
      {tapKind && (
        <div className="banner">
          Tap the map where you found: <strong>{MARK_INFO[tapKind].label}</strong>{' '}
          <button className="btn ghost small" onClick={() => setTapKind(null)}>Cancel</button>
        </div>
      )}

      {last && (
        <section className="card scout-last">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>
              {MARK_INFO[last.kind].icon} {MARK_INFO[last.kind].label} marked
            </strong>
            <button className="btn ghost small" onClick={async () => { await remove('marks', last.id); setLast(null); }}>Undo</button>
          </div>
          {DETAILS[last.kind] && (
            <div className="chips" style={{ marginTop: 8 }}>
              {DETAILS[last.kind]!.map((d) => (
                <button key={d} className={last.detail === d ? 'active' : ''} onClick={async () => { const m = { ...last, detail: last.detail === d ? null : d }; await save('marks', m); setLast(m); }}>
                  {d}
                </button>
              ))}
            </div>
          )}
          <input
            className="input"
            placeholder="Note (optional)"
            defaultValue={last.note}
            key={last.id}
            onBlur={async (e) => { if (e.target.value !== last.note) { const m = { ...last, note: e.target.value }; await save('marks', m); setLast(m); } }}
          />
        </section>
      )}

      {GROUPS.map((g) => {
        const kinds = SCOUT_KINDS[species][g];
        return (
          <section className="card" key={g}>
            <h3 className="scout-group">
              {FIELD_KEYS.some((k) => k.group === g && k.species.includes(species)) && (
                <button className="guide-link" onClick={() => setGuide({ group: g })}>
                  How to tell ›
                </button>
              )}
              {GROUP_LABEL[g]}
              {counts.get(g) ? <span className="muted small"> · {counts.get(g)} logged</span> : null}
            </h3>
            <div className="scout-grid">
              {kinds.map((k) => (
                <button key={k} className="scout-btn" disabled={!!busy} onClick={() => log(k)}>
                  <span className="scout-ico">{busy === k ? '…' : MARK_INFO[k].icon}</span>
                  <span>{MARK_INFO[k].label}</span>
                  {finds.some((f) => f.kind === k) && <span className="scout-count">{finds.filter((f) => f.kind === k).length}</span>}
                </button>
              ))}
            </div>
          </section>
        );
      })}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>{species === 'deer' ? 'Best stand locations' : 'Best setups'}</h2>
        <div ref={el} className="scout-map" />
        {!picks.length && <p className="muted">Log a few finds (sign plus food or cover works best) and the best spots to hunt show up here.</p>}
        {picks.map((p, i) => {
          const d = me ? distanceM(me.lat, me.lon, p.lat, p.lon) : null;
          return (
            <div key={`${p.lat},${p.lon}`} className={`scout-pickcard${i === 0 ? ' best' : ''}`}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                <strong>{i === 0 ? '★ Best spot to hunt' : `Option ${i + 1}`}</strong>
                {d != null && <span className="muted small">{formatDistance(d)} {compass8(bearingDeg(me!.lat, me!.lon, p.lat, p.lon))} of you</span>}
              </div>
              <ul className="small" style={{ margin: '6px 0', paddingLeft: 18 }}>
                {p.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p className="small" style={{ margin: '4px 0' }}>
                {species === 'deer' ? (
                  <>
                    Face <strong>{p.facing}</strong>. Hunt it on a <strong>{p.winds.join(', ')}</strong> wind so your scent blows away from where deer come from.
                  </>
                ) : (
                  <>
                    Face <strong>{p.facing}</strong>, toward where the birds come from. Turkeys can't smell you, so wind matters less, but calm mornings carry gobbles and calls farther.
                  </>
                )}
              </p>
              <p className="small muted" style={{ margin: '4px 0' }}>{p.setup}</p>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn ghost small" onClick={() => showOnMap(p)}>Show on map</button>
                <a className="btn ghost small" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(5)},${p.lon.toFixed(5)}&travelmode=walking`} target="_blank" rel="noreferrer">Walk there</a>
                <button className="btn primary small" onClick={() => saveStand(p, i)}>Save as {species === 'turkey' ? 'setup' : 'stand'}</button>
              </div>
            </div>
          );
        })}
        {savedStand && <p className="small">Saved. It's saved to {savedPlace?.name ?? place.name} and shows on the Forecast map and in your stand rankings there, with its best winds.</p>}
      </section>

      {finds.length > 0 && (
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Logged here ({finds.length})</h3>
          {finds.slice(0, 30).map((f) => (
            <div className="list-row" key={f.id}>
              <button className="btn ghost small" style={{ flex: 1, justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => showOnMap(f)}>
                {MARK_INFO[f.kind].icon} {MARK_INFO[f.kind].label}
                {f.detail ? ` · ${f.detail}` : ''}
                <span className="muted"> · {new Date(f.t).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
              </button>
              <button className="btn ghost small danger" aria-label="Delete" onClick={() => remove('marks', f.id)}>✕</button>
            </div>
          ))}
        </section>
      )}

      <details className="card">
        <summary><strong>What to look for</strong></summary>
        <ul className="small" style={{ paddingLeft: 18 }}>
          {SCOUT_TIPS[species].map((t) => (
            <li key={t} style={{ marginBottom: 6 }}>{t}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
