import { savedPlaceFor } from '../lib/placeStands';
import { deleteAccount, eraseThisPhone } from '../lib/deleteAccount';
import { WEB_URL, isNative } from '../lib/native';
import { HABITAT_LABEL, type Habitat } from '../lib/landManagement';
import { brandById, CAMERA_BRANDS, DATE_ORDER_LABEL, type DateOrder } from '../lib/cameraBrands';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useData } from '../lib/data/store';
import { newId, type AiTier, type Camera, type DeerMethod, type SavedPlace, type Stand, type TurkeyMethod, type TurkeyWeapon, type UserSettings } from '../lib/data/types';
import { WEAPON_ORDER, WEAPONS } from '../lib/weapons';
import { ALL_STATES } from '../lib/regs';
import { AGE_OPTIONS } from '../lib/maturity';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';
import { newShareToken, webcalFeedUrl } from '../lib/invites';
import { SUPABASE_URL } from '../config';
import { SeasonEditor } from './SeasonEditor';
import { JoinPlace, SharePanel } from './Sharing';
import { removeMember } from '../lib/sharing';
import { getDevicePosition, searchPlaces, type SearchResult } from '../lib/location';
import { useRut } from '../lib/useRut';
import { RutCard } from './RutCard';
import { COMPASS_8 } from '../lib/weather';
import { FACING_NAME, STRUCTURE_ICON, STRUCTURE_LABEL, standStructure, windsForFacing } from '../lib/wind';

const MapPicker = lazy(() => import('./MapPicker'));

function CoordsField({ lat, lon, onChange }: { lat: number | null; lon: number | null; onChange: (lat: number | null, lon: number | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="coords">
      <div className="row">
        <input className="input" inputMode="decimal" placeholder="Latitude" value={lat ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value), lon)} />
        <input className="input" inputMode="decimal" placeholder="Longitude" value={lon ?? ''} onChange={(e) => onChange(lat, e.target.value === '' ? null : Number(e.target.value))} />
      </div>
      <button
        type="button"
        className="btn small"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            const p = await getDevicePosition();
            onChange(Number(p.lat.toFixed(6)), Number(p.lon.toFixed(6)));
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Locating…' : '📍 Use my current location'}
      </button>
      {err && <p className="error small">{err}</p>}
    </div>
  );
}

/** Find a place by town name or US ZIP code. */
function PlaceSearch({ onPick }: { onPick: (r: { lat: number; lon: number; label: string }) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const id = setTimeout(() => {
      setErr(null);
      searchPlaces(q.trim(), ctrl.signal)
        .then((r) => {
          setResults(r);
          if (!r.length) setErr('No matches.');
        })
        .catch((e) => e.name !== 'AbortError' && setErr('Search is unavailable right now.'));
    }, 350);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [q]);
  return (
    <div className="place-search">
      <input className="input" type="search" placeholder="Find by town or ZIP code" value={q} onChange={(e) => setQ(e.target.value)} />
      {results.length > 0 && (
        <ul className="results">
          {results.slice(0, 5).map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <button
                type="button"
                onClick={() => {
                  onPick({ lat: Number(r.lat.toFixed(5)), lon: Number(r.lon.toFixed(5)), label: r.detail ? `${r.name}, ${r.detail}` : r.name });
                  setQ('');
                  setResults([]);
                }}
              >
                <strong>{r.name}</strong>
                <span className="muted">{r.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {err && <p className="small muted">{err}</p>}
    </div>
  );
}

function PlaceSelect({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { rows } = useData();
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">No hunting place</option>
      {rows.places.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

/** A settings group that opens on tap; the closed row shows the current value. */
function Section({ title, children, hint, summary, open }: { title: string; hint?: string; summary?: string | null; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="card setting" open={open}>
      <summary>
        <span className="setting-title">{title}</span>
        {summary && <span className="setting-summary">{summary}</span>}
      </summary>
      <div className="setting-body">
        {hint && <p className="small muted">{hint}</p>}
        {children}
      </div>
    </details>
  );
}

function PlacesSection() {
  const { rows, save, remove, isMine, auth, userId } = useData();
  const [draft, setDraft] = useState<SavedPlace | null>(null);
  const [sharing, setSharing] = useState<SavedPlace | null>(null);
  const [onMap, setOnMap] = useState(false);
  const setPrimary = async (id: string) => {
    for (const p of rows.places) if (p.is_primary !== (p.id === id)) await save('places', { ...p, is_primary: p.id === id });
  };
  return (
    <Section title="Hunting places" summary={rows.places.length ? `${rows.places.length} place${rows.places.length === 1 ? '' : 's'}` : 'None yet'} hint="Farms, leases, or public land you hunt. Your primary place opens by default.">
      {rows.places.map((p) => (
        <div key={p.id} className="list-row">
          <div>
            <strong>{p.name}</strong> {p.is_primary && <span className="pill phase">Primary</span>}
            {!isMine(p) && <span className="pill">Shared with you</span>}
            <div className="small muted">
              {p.land ? `${p.land === 'public' ? 'Public' : 'Private'} land · ` : ''}
              {p.manager ? `You manage it${p.acres ? ` · ${p.acres} acres` : ''} · ` : ''}
              {p.lat.toFixed(4)}, {p.lon.toFixed(4)}
              {p.area?.county ? ` · ${p.area.county} County${p.area.season ? ` ${p.area.season}` : ''} harvest data` : ''}
            </div>
          </div>
          <div className="row">
            {isMine(p) ? (
              <>
                {!p.is_primary && (
                  <button className="btn small" onClick={() => setPrimary(p.id)}>
                    Make primary
                  </button>
                )}
                <button className="btn small" onClick={() => setDraft(p)}>
                  Edit
                </button>
                {auth === 'signed-in' && (
                  <button className="btn small" onClick={() => setSharing(p)}>
                    Share
                  </button>
                )}
              </>
            ) : (
              <button
                className="btn small ghost danger"
                onClick={async () => {
                  if (!userId || !confirm(`Leave ${p.name}? You'll stop seeing its stands, marks and partners' hunts.`)) return;
                  try {
                    await removeMember(p.id, userId);
                    location.reload();
                  } catch (e) {
                    alert((e as Error).message);
                  }
                }}
              >
                Leave
              </button>
            )}
          </div>
        </div>
      ))}
      {sharing && <SharePanel place={sharing} onClose={() => setSharing(null)} />}
      {draft ? (
        <form
          className="editor"
          onSubmit={async (e) => {
            e.preventDefault();
            if (draft.lat == null || draft.lon == null) return;
            await save('places', { ...draft, is_primary: draft.is_primary || rows.places.length === 0 });
            setDraft(null);
          }}
        >
          <input className="input" placeholder="Name, e.g. Back 40" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <div className="seg mini">
            <button type="button" className={!onMap ? 'active' : ''} onClick={() => setOnMap(false)}>
              Search / coords
            </button>
            <button type="button" className={onMap ? 'active' : ''} onClick={() => setOnMap(true)}>
              📍 Drop a pin
            </button>
          </div>
          {onMap ? (
            <>
              <Suspense fallback={<p className="small muted">Loading map…</p>}>
                <MapPicker lat={draft.lat ?? null} lon={draft.lon ?? null} onChange={(lat, lon) => setDraft({ ...draft, lat, lon })} />
              </Suspense>
              {draft.lat != null && draft.lon != null && <p className="small muted">Pin at {draft.lat.toFixed(5)}, {draft.lon.toFixed(5)}</p>}
            </>
          ) : (
            <>
              <PlaceSearch onPick={(r) => setDraft({ ...draft, lat: r.lat, lon: r.lon, name: draft.name || r.label })} />
              <CoordsField lat={draft.lat} lon={draft.lon} onChange={(lat, lon) => setDraft({ ...draft, lat: lat as number, lon: lon as number })} />
            </>
          )}
          <div className="seg">
            {(['private', 'public'] as const).map((l) => (
              <button type="button" key={l} className={draft.land === l ? 'active' : ''} onClick={() => setDraft({ ...draft, land: l })}>
                {l === 'private' ? 'Private land' : 'Public land'}
              </button>
            ))}
          </div>
          {draft.land !== 'public' && (
            <>
              <label className="toggle">
                <input type="checkbox" checked={!!draft.manager} onChange={(e) => setDraft({ ...draft, manager: e.target.checked ? 'owner' : null })} /> I manage this property
              </label>
              <p className="small muted">Adds a Land tab with habitat and management advice for deer and turkeys, season by season.</p>
              {draft.manager && (
                <>
                  <label className="field">
                    <span>Acres</span>
                    <input className="input" inputMode="numeric" placeholder="e.g. 120" value={draft.acres ?? ''} onChange={(e) => setDraft({ ...draft, acres: e.target.value.trim() === '' ? null : Math.max(0, Number(e.target.value) || 0) })} />
                  </label>
                  <div className="field">
                    <span>What’s on the property? (tap all that apply)</span>
                    <div className="chip-toggles wrap">
                      {(Object.keys(HABITAT_LABEL) as Habitat[]).map((h) => {
                        const on = draft.habitat?.includes(h) ?? false;
                        return (
                          <button
                            type="button"
                            key={h}
                            className={`chip-toggle ${on ? 'on' : ''}`}
                            onClick={() => setDraft({ ...draft, habitat: on ? (draft.habitat ?? []).filter((x) => x !== h) : [...(draft.habitat ?? []), h] })}
                          >
                            {HABITAT_LABEL[h]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
          <div className="row">
            <button className="btn primary">Save</button>
            <button type="button" className="btn ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            {rows.places.some((p) => p.id === draft.id) && (
              <button type="button" className="btn ghost danger" onClick={() => { remove('places', draft.id); setDraft(null); }}>
                Delete
              </button>
            )}
          </div>
        </form>
      ) : (
        <button className="btn block" onClick={() => { setOnMap(true); setDraft({ id: newId(), name: '', lat: null as unknown as number, lon: null as unknown as number, is_primary: false }); }}>
          + Add hunting place
        </button>
      )}
      <JoinPlace />
    </Section>
  );
}

function StandsSection({ currentPlaceId }: { currentPlaceId: string | null }) {
  const { rows, save, remove } = useData();
  const [draft, setDraft] = useState<Stand | null>(null);
  // Grouped by property: each property's stands and blinds show only when you hunt there.
  const groups = [
    ...rows.places.map((p) => ({ id: p.id as string | null, name: p.name, stands: rows.stands.filter((s) => s.place_id === p.id) })),
    { id: null, name: 'Not saved to a property', stands: rows.stands.filter((s) => !s.place_id || !rows.places.some((p) => p.id === s.place_id)) },
  ].filter((g) => g.stands.length);
  return (
    <Section title="Stands & blinds" summary={rows.stands.length ? `${rows.stands.length}` : 'None yet'} hint="Each stand or blind is saved to a property and only shows when you're hunting there. Set the direction each one faces: the app works out which winds suit it, so your scent blows behind you.">
      {groups.map((g) => (
        <div key={g.id ?? 'none'}>
          <h4 className="stand-group">
            {g.name}
            {g.id === currentPlaceId && <span className="pill phase">Hunting here</span>}
          </h4>
          {!g.id && <p className="small warn-text">Edit these and pick a property so they show up when you hunt there.</p>}
      {g.stands.map((s) => (
        <div key={s.id} className="list-row">
          <div>
            <strong>{s.name}</strong> <span className="muted small">{STRUCTURE_ICON[standStructure(s)]} {STRUCTURE_LABEL[standStructure(s)]}</span>
            <div className="small muted">
              {s.facing ? `Faces ${FACING_NAME[s.facing]} · best winds ${s.winds.join(', ')}` : s.winds.length ? `Winds: ${s.winds.join(', ')}` : 'Direction not set'}
              {s.lat == null && ' · no location'}
            </div>
          </div>
          <button className="btn small" onClick={() => setDraft(s)}>
            Edit
          </button>
        </div>
      ))}
        </div>
      ))}
      {draft ? (
        <form
          className="editor"
          onSubmit={async (e) => {
            e.preventDefault();
            await save('stands', draft);
            setDraft(null);
          }}
        >
          <input className="input" placeholder="Name, e.g. Creek Bottom" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <span className="small">What kind of setup is it? (changes how your scent plays on the wind)</span>
          <div className="seg wrap">
            {(['tree', 'saddle', 'box', 'ground', 'open'] as const).map((k) => (
              <button
                type="button"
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
          <p className="small muted">For a saddle or an all-around blind. The coach stops grading a fixed wind and instead tells you which way to set up for the wind you've got.</p>
          <label className="field">
            <span>Property (it shows only when you hunt here)</span>
            <PlaceSelect value={draft.place_id} onChange={(place_id) => setDraft({ ...draft, place_id })} />
          </label>
          <span className="small">Which direction does it face? (the way you look toward the deer)</span>
          <div className="wind-picks">
            {COMPASS_8.map((w) => (
              <button type="button" key={w} className={draft.facing === w ? 'active' : ''} onClick={() => setDraft({ ...draft, facing: w, winds: windsForFacing(w) })}>
                {w}
              </button>
            ))}
          </div>
          <span className="small muted">
            {draft.facing
              ? `Faces ${FACING_NAME[draft.facing]}. Best on ${draft.winds.join(', ')} winds, which blow your scent behind you.`
              : 'Pick a direction and the app works out which winds suit this stand.'}
          </span>
          <label className="field">
            <span>Main food nearby</span>
            <select className="input" value={draft.food ?? ''} onChange={(e) => setDraft({ ...draft, food: (e.target.value || null) as Stand['food'] })}>
              <option value="">Not set</option>
              <option value="acorns">Acorns / oaks</option>
              <option value="ag_standing">Standing crops (corn, beans)</option>
              <option value="ag_cut">Cut crop field</option>
              <option value="food_plot">Food plot</option>
              <option value="browse">Browse / thick cover</option>
              <option value="water">Water</option>
              <option value="none">Travel route / funnel</option>
            </select>
          </label>
          <label className="field">
            <span>Terrain (for thermals)</span>
            <select className="input" value={draft.terrain ?? ''} onChange={(e) => setDraft({ ...draft, terrain: (e.target.value || null) as Stand['terrain'] })}>
              <option value="">Not set</option>
              <option value="ridge">Ridge top</option>
              <option value="hillside">Hillside / bench</option>
              <option value="bottom">Creek bottom / low ground</option>
              <option value="flat">Flat ground</option>
            </select>
          </label>
          <div className="row wrap">
            <label className="field grow">
              <span>Bedding area is to the</span>
              <select className="input" value={draft.bedding ?? ''} onChange={(e) => setDraft({ ...draft, bedding: (e.target.value || null) as Stand['bedding'] })}>
                <option value="">Not sure</option>
                {COMPASS_8.map((d) => (
                  <option key={d} value={d}>
                    {FACING_NAME[d]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field grow">
              <span>You walk in from the</span>
              <select className="input" value={draft.access ?? ''} onChange={(e) => setDraft({ ...draft, access: (e.target.value || null) as Stand['access'] })}>
                <option value="">Not set</option>
                {COMPASS_8.map((d) => (
                  <option key={d} value={d}>
                    {FACING_NAME[d]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <span className="small">Location</span>
          <CoordsField lat={draft.lat} lon={draft.lon} onChange={(lat, lon) => setDraft({ ...draft, lat, lon })} />
          <input className="input" placeholder="Notes (optional)" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          <div className="row">
            <button className="btn primary">Save</button>
            <button type="button" className="btn ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            {rows.stands.some((s) => s.id === draft.id) && (
              <button type="button" className="btn ghost danger" onClick={() => { remove('stands', draft.id); setDraft(null); }}>
                Delete
              </button>
            )}
          </div>
        </form>
      ) : (
        <button
          className="btn block"
          onClick={() => setDraft({ id: newId(), name: '', place_id: currentPlaceId ?? rows.places.find((p) => p.is_primary)?.id ?? null, lat: null, lon: null, winds: [], facing: null, kind: 'stand', structure: 'tree', notes: '' })}
        >
          + Add stand or blind
        </button>
      )}
    </Section>
  );
}

export function CamerasSection({ currentPlaceId = null, open }: { currentPlaceId?: string | null; open?: boolean }) {
  const { rows, save, remove } = useData();
  const [draft, setDraft] = useState<Camera | null>(null);
  // Grouped by property: a camera's photos and deer show when you hunt that property.
  const groups = [
    ...rows.places.map((p) => ({ id: p.id as string | null, name: p.name, cams: rows.cameras.filter((c) => c.place_id === p.id) })),
    { id: null, name: 'Not saved to a property', cams: rows.cameras.filter((c) => !c.place_id || !rows.places.some((p) => p.id === c.place_id)) },
  ].filter((g) => g.cams.length);
  return (
    <Section open={open} title="Trail cameras" summary={rows.cameras.length ? `${rows.cameras.length}` : 'None yet'} hint="Each camera is saved to a property: its photos and the deer it catches show when you hunt there. Pick its brand so the app reads its photos correctly, and set its location by standing at it and tapping Use my current location.">
      {groups.map((g) => (
        <div key={g.id ?? 'none'}>
          <h4 className="stand-group">
            {g.name}
            {g.id === currentPlaceId && <span className="pill phase">Hunting here</span>}
          </h4>
          {!g.id && <p className="small warn-text">Edit these and pick a property so their photos and deer show up when you hunt there.</p>}
      {g.cams.map((c) => (
        <div key={c.id} className="list-row">
          <div>
            <strong>{c.name}</strong>
            <div className="small muted">
              {brandById(c.brand).id !== 'other' ? `${brandById(c.brand).name} · ` : ''}
              {rows.sightings.filter((s) => s.camera_id === c.id).length} photos
              {c.stand_id && rows.stands.find((s) => s.id === c.stand_id) ? ` · hunting spot: ${rows.stands.find((s) => s.id === c.stand_id)!.name}` : ' · no hunting spot'}
              {c.lat == null && ' · no location'}
            </div>
          </div>
          <button className="btn small" onClick={() => setDraft(c)}>
            Edit
          </button>
        </div>
      ))}
        </div>
      ))}
      {draft ? (
        <form
          className="editor"
          onSubmit={async (e) => {
            e.preventDefault();
            await save('cameras', draft);
            setDraft(null);
          }}
        >
          <input className="input" placeholder="Name, e.g. Ridge Scrape Cam" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <label className="field">
            <span>Camera brand</span>
            <select className="input" value={draft.brand ?? 'other'} onChange={(e) => setDraft({ ...draft, brand: e.target.value })}>
              {CAMERA_BRANDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <span className="small muted">{brandById(draft.brand).models}. Tells the app where this camera prints the date, time and temperature.</span>
          </label>
          <label className="field">
            <span>Date format on its photos</span>
            <select className="input" value={draft.date_order ?? 'auto'} onChange={(e) => setDraft({ ...draft, date_order: e.target.value as DateOrder })}>
              {(Object.keys(DATE_ORDER_LABEL) as DateOrder[]).map((k) => (
                <option key={k} value={k}>
                  {k === 'auto' ? `Automatic${brandById(draft.brand).dateOrder !== 'auto' ? ` (${DATE_ORDER_LABEL[brandById(draft.brand).dateOrder].split(' (')[0]})` : ''}` : DATE_ORDER_LABEL[k]}
                </option>
              ))}
            </select>
            <span className="small muted">Change this only if photo dates come out wrong (for example, a camera set to day/month/year).</span>
          </label>
          <label className="field">
            <span>Hunting spot (stand or blind) this camera watches</span>
            <select className="input" value={draft.stand_id ?? ''} onChange={(e) => setDraft({ ...draft, stand_id: e.target.value || null })}>
              <option value="">Not assigned</option>
              {rows.stands.filter((s) => !draft.place_id || s.place_id === draft.place_id).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Property (its photos and deer show when you hunt here)</span>
            <PlaceSelect value={draft.place_id} onChange={(place_id) => setDraft({ ...draft, place_id })} />
          </label>
          <CoordsField lat={draft.lat} lon={draft.lon} onChange={(lat, lon) => setDraft({ ...draft, lat, lon })} />
          <input className="input" placeholder="Notes, e.g. over mock scrape" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          <div className="row">
            <button className="btn primary">Save</button>
            <button type="button" className="btn ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            {rows.cameras.some((c) => c.id === draft.id) && (
              <button type="button" className="btn ghost danger" onClick={() => { remove('cameras', draft.id); setDraft(null); }}>
                Delete
              </button>
            )}
          </div>
        </form>
      ) : (
        <button className="btn block" onClick={() => setDraft({ id: newId(), name: '', place_id: currentPlaceId ?? rows.places.find((p) => p.is_primary)?.id ?? null, lat: null, lon: null, notes: '', brand: rows.cameras[rows.cameras.length - 1]?.brand ?? 'other', date_order: 'auto' })}>
          + Add trail camera
        </button>
      )}
    </Section>
  );
}

const TIERS: { value: AiTier; name: string; price: string; detail: string }[] = [
  { value: 'off', name: 'Free', price: '$0', detail: 'You pick which buck is in each photo. Pattern learning and target-buck recommendations work the same.' },
  { value: 'basic', name: 'Basic AI', price: '≈ $1–2 per 1,000 photos', detail: 'A smaller, faster Claude model sorts photos (buck, doe, empty) and reads the date and time stamp. It is less reliable at telling similar bucks apart.' },
  { value: 'pro', name: 'Pro AI', price: '≈ 3–8¢ per photo', detail: 'Claude Opus compares antlers against your known bucks, flags new bucks, and reads the date and time stamp.' },
];

function AiUpgradeSection() {
  const { auth, repo, settings, setSettings } = useData();
  const [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const signedIn = auth === 'signed-in';
  return (
    <Section title="AI upgrade" summary={settings.aiTier === 'off' ? 'Off (free)' : settings.aiTier === 'basic' ? 'Basic' : 'Pro'} hint="Optional. The app is free without it. AI usage is billed by Anthropic to your own API account, with a spending limit you set.">
      <div className="tiers">
        {TIERS.map((t) => (
          <button
            key={t.value}
            className={`tier ${settings.aiTier === t.value ? 'active' : ''}`}
            disabled={!signedIn && t.value !== 'off'}
            onClick={() => {
              setSettings({ ...settings, aiTier: t.value });
              setCheck(null);
            }}
          >
            <span className="tier-head">
              <strong>{t.name}</strong>
              <span className="tier-price">{t.price}</span>
            </span>
            <span className="small muted">{t.detail}</span>
          </button>
        ))}
      </div>
      {!signedIn && <p className="small muted">AI upgrades need accounts to be switched on (SETUP.md, Part 1).</p>}
      {signedIn && settings.aiTier !== 'off' && (
        <>
          <p className="small">
            One-time setup: add your Anthropic API key to Supabase (SETUP.md, Part 2). Then test it here.
          </p>
          <button
            className="btn small"
            disabled={checking || !repo.checkAi}
            onClick={async () => {
              setChecking(true);
              try {
                setCheck(await repo.checkAi!());
              } finally {
                setChecking(false);
              }
            }}
          >
            {checking ? 'Checking…' : 'Test AI setup'}
          </button>
          {check && <p className={check.ok ? 'small ok-text' : 'small warn-text'}>{check.ok ? '✓ ' : ''}{check.message}</p>}
        </>
      )}
    </Section>
  );
}

const DEER_METHODS: [DeerMethod, string][] = [
  ['rattle', 'Rattling'],
  ['grunt', 'Grunt / bleat calls'],
  ['decoy', 'Deer decoy'],
  ['scent', 'Scents & drags'],
  ['mock_scrape', 'Mock scrapes'],
];
const TURKEY_METHODS: [TurkeyMethod, string][] = [
  ['box', 'Box call'],
  ['slate', 'Slate / pot call'],
  ['mouth', 'Mouth call'],
  ['locator', 'Locator calls (owl, crow)'],
  ['decoy', 'Decoys'],
  ['blind', 'Ground blind'],
  ['run_gun', 'Run & gun'],
];

function toggleIn<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function AlertsSection() {
  const { settings, setSettings, auth } = useData();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    pushState().then(setState).catch(() => setState('unsupported'));
  }, []);
  const set = (patch: Partial<UserSettings>) => setSettings({ ...settings, ...patch });
  const signedIn = auth === 'signed-in';
  return (
    <Section title="Alerts" summary={settings.alertNightBefore || settings.alertDaylightBuck || settings.alertGoodDay ? 'On' : 'Off'} hint="Push notifications on this phone, even when the app is closed.">
      {!signedIn && <p className="small muted">Alerts need an account.</p>}
      {signedIn && (
        <>
          {state === 'needs-install' && (
            <p className="small warn-text">On iPhone, add this app to your Home Screen first (Share → Add to Home Screen), open it from there, then turn alerts on.</p>
          )}
          {state === 'unsupported' && <p className="small warn-text">This browser can't receive notifications. Try Chrome on Android, or the Home Screen app on iPhone (iOS 16.4+).</p>}
          {state === 'denied' && <p className="small warn-text">Notifications are blocked for this app. Allow them in your phone's settings, then come back.</p>}
          {(state === 'off' || state === 'on') && (
            <div className="row">
              <button
                className={`btn small ${state === 'on' ? '' : 'primary'}`}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setMsg(null);
                  try {
                    if (state === 'on') await disablePush();
                    else {
                      await enablePush();
                      if (!settings.alertNightBefore && !settings.alertDaylightBuck && !settings.alertGoodDay) set({ alertNightBefore: true, alertDaylightBuck: true, alertGoodDay: true });
                    }
                    setState(await pushState());
                  } catch (e) {
                    setMsg((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Working…' : state === 'on' ? 'Turn off on this phone' : '🔔 Turn on alerts on this phone'}
              </button>
              {state === 'on' && <span className="small ok-text">✓ On for this phone</span>}
            </div>
          )}
          {msg && <p className="small error">{msg}</p>}
          <label className="toggle">
            <input type="checkbox" checked={settings.alertNightBefore} onChange={(e) => set({ alertNightBefore: e.target.checked })} /> Night before: tomorrow's top-ranked sit
          </label>
          <label className="field">
            <span>Send it at</span>
            <input className="input" type="time" value={settings.alertTime} onChange={(e) => set({ alertTime: e.target.value || '19:30' })} />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={settings.alertGoodDay} onChange={(e) => set({ alertGoodDay: e.target.checked })} /> A great hunting day is coming up this week (a couple of days' notice)
          </label>
{settings.species === 'deer' && (
          <label className="toggle">
            <input type="checkbox" checked={settings.alertDaylightBuck} onChange={(e) => set({ alertDaylightBuck: e.target.checked })} /> A mature or target buck shows up on camera in daylight
          </label>
          )}
          <p className="small muted">
            Night-before alerts are planned from the latest forecast each time you open the app (it plans 3 nights ahead), so open it every day or two. Camera alerts go out when new photos reach the app. Trail-cam companies don't let other apps pull photos automatically, so they arrive when you (or a hunting partner on your account) import them.
          </p>
        </>
      )}
    </Section>
  );
}

function ShareWithCrewSection() {
  const { settings, setSettings, auth } = useData();
  const contacts = settings.huntingContacts ?? [];
  type HC = { name: string; email?: string; phone?: string };
  const setContacts = (next: HC[]) => setSettings({ ...settings, huntingContacts: next });
  const update = (i: number, patch: Partial<HC>) => setContacts(contacts.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const signedIn = auth === 'signed-in';

  // Enabling any sharing mints the token used by the feed and RSVP links.
  const token = settings.shareToken;
  const setFlag = (patch: Partial<typeof settings>) => {
    const turningOn = ('inviteFeed' in patch && patch.inviteFeed) || ('inviteEmailWeekly' in patch && patch.inviteEmailWeekly);
    setSettings({ ...settings, ...patch, shareToken: settings.shareToken ?? (turningOn ? newShareToken() : settings.shareToken) });
  };
  const feedLink = token ? webcalFeedUrl(SUPABASE_URL, token) : '';
  const on = settings.inviteFeed || settings.inviteEmailWeekly;

  return (
    <Section
      title="Share with your crew"
      summary={on ? 'On' : 'Off'}
      hint="Automatically let the people you hunt with (a spouse, a hunting partner) know when a good day is coming — on their calendar and by email. Nothing is sent by hand; their details stay on your device and your own account."
    >
      {!signedIn && <p className="small muted">Sharing needs an account.</p>}
      {signedIn && (
        <>
          <label className="toggle">
            <input type="checkbox" checked={settings.inviteFeed} onChange={(e) => setFlag({ inviteFeed: e.target.checked })} /> 📆 Private calendar feed — the good days appear on your crew's calendar and refresh automatically
          </label>
          {settings.inviteFeed && feedLink && (
            <div className="row" style={{ gap: 8 }}>
              <input className="input" readOnly value={feedLink} onFocus={(e) => e.currentTarget.select()} />
              <button className="btn small" onClick={() => void navigator.clipboard?.writeText(feedLink)}>
                Copy
              </button>
              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button className="btn small" onClick={() => void navigator.share({ title: 'Subscribe to my hunting days', url: feedLink }).catch(() => {})}>
                  Send
                </button>
              )}
            </div>
          )}
          {settings.inviteFeed && <p className="small muted">Send this link once; they tap “Subscribe”. Good days then show up on their calendar on their own — with a one-tap “I’m in” that notifies you.</p>}

          <label className="toggle">
            <input type="checkbox" checked={settings.inviteEmailWeekly} onChange={(e) => setFlag({ inviteEmailWeekly: e.target.checked })} /> 📅 Email the good days to my crew each week
          </label>

          <p className="small" style={{ fontWeight: 600, marginBottom: 4 }}>Your crew</p>
          {contacts.map((c, i) => (
            <div className="contact-row" key={i}>
              <div className="row">
                <input className="input" placeholder="Name" value={c.name} onChange={(e) => update(i, { name: e.target.value })} />
                <button className="btn small" aria-label="Remove" onClick={() => setContacts(contacts.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
              <input className="input" type="email" inputMode="email" placeholder="Email (for the weekly invite)" value={c.email ?? ''} onChange={(e) => update(i, { email: e.target.value })} />
            </div>
          ))}
          <button className="btn small" onClick={() => setContacts([...contacts, { name: '', email: '' }])}>
            + Add a person
          </button>
          <p className="small muted">
            When a good day lands, the automatic push also reaches anyone on your shared account. The weekly email needs an email service set up on the server (see SETUP); until then, the calendar feed works on its own.
          </p>
        </>
      )}
    </Section>
  );
}

function HowIHuntSection() {
  const { settings, setSettings } = useData();
  const set = (patch: Partial<UserSettings>) => setSettings({ ...settings, ...patch });
  const turkey = settings.species === 'turkey';
  return (
    <Section title="How I hunt" summary={`${WEAPONS[turkey ? settings.turkeyWeapon : settings.deerWeapon].label} · ${settings.callingSkill}`} hint={turkey ? 'Your turkey weapon, calls and experience tailor Top sits, the calling plan and tips. Switch to 🦌 at the top for deer settings.' : 'Your deer weapon, tactics and experience tailor Top sits, the calling plan and tips. Switch to 🦃 at the top for turkey settings.'}>
      {turkey ? (
        <>
          <span className="small">Turkey weapon</span>
          <div className="weapon-grid">
            {WEAPON_ORDER.filter((w) => WEAPONS[w].species.includes('turkey')).map((w) => (
              <button key={w} className={settings.turkeyWeapon === w ? 'active' : ''} onClick={() => set({ turkeyWeapon: w as TurkeyWeapon })}>
                <span>{WEAPONS[w].icon}</span> {WEAPONS[w].label}
              </button>
            ))}
          </div>
          <span className="small">Calls & tactics I use</span>
          <div className="chips wrap">
            {TURKEY_METHODS.map(([k, label]) => (
              <button key={k} className={`chip ${settings.turkeyMethods.includes(k) ? 'active' : ''}`} onClick={() => set({ turkeyMethods: toggleIn(settings.turkeyMethods, k) })}>
                {label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <span className="small">Deer weapon</span>
          <div className="weapon-grid">
            {WEAPON_ORDER.map((w) => (
              <button key={w} className={settings.deerWeapon === w ? 'active' : ''} onClick={() => set({ deerWeapon: w, maxShotYards: WEAPONS[w].yards.deer })}>
                <span>{WEAPONS[w].icon}</span> {w === 'shotgun' ? 'Shotgun (slugs)' : WEAPONS[w].label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Longest shot I'll take at a deer (yards)</span>
            <input className="input" type="number" min={5} max={400} value={settings.maxShotYards} onChange={(e) => set({ maxShotYards: Number(e.target.value) || 30 })} />
          </label>
          <span className="small">Deer tactics I use</span>
          <div className="chips wrap">
            {DEER_METHODS.map(([k, label]) => (
              <button key={k} className={`chip ${settings.deerMethods.includes(k) ? 'active' : ''}`} onClick={() => set({ deerMethods: toggleIn(settings.deerMethods, k) })}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      <span className="small">Calling experience</span>
      <div className="seg">
        {(['beginner', 'intermediate', 'advanced'] as const).map((k) => (
          <button key={k} className={settings.callingSkill === k ? 'active' : ''} onClick={() => set({ callingSkill: k })}>
            {k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>
      {!turkey && (
        <>
          <span className="small">Scent control</span>
          <div className="seg">
            {(['basic', 'thorough'] as const).map((k) => (
              <button key={k} className={settings.scentControl === k ? 'active' : ''} onClick={() => set({ scentControl: k })}>
                {k === 'basic' ? 'Basic (play the wind)' : 'Thorough (wash, spray, sealed clothes)'}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Mature buck = this age or older</span>
            <select className="input" value={settings.matureAge} onChange={(e) => set({ matureAge: Number(e.target.value) })}>
              {AGE_OPTIONS.slice(1, 4).map((a) => (
                <option key={a} value={a}>
                  {a} years
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </Section>
  );
}

function SeasonSection({ lat, lon }: { lat: number | null; lon: number | null }) {
  const { settings, setSettings } = useData();
  const set = (patch: Partial<typeof settings>) => setSettings({ ...settings, ...patch });
  const num = (v: string) => (v === '' ? 0 : Number(v));
  return (
    <Section title="Season & property" summary={settings.stateCode ? (ALL_STATES[settings.stateCode]?.name ?? settings.stateCode) : 'Pick your state'} hint="These shape the forecast and the coach: hunting pressure, legal shooting time, how deer respond to calling, and turkey timing.">
      <SeasonEditor lat={lat} lon={lon} />
      <label className="toggle">
        <input type="checkbox" checked={settings.publicLand} onChange={(e) => set({ publicLand: e.target.checked })} /> I mostly hunt public land (more pressure, especially weekends)
      </label>

      <span className="small">Legal shooting time (minutes before sunrise / after sunset). Check your state's rules.</span>
      <div className="row wrap legal-grid">
        {settings.species === 'deer' ? (
          <>
        <label className="field">
          <span>Deer: before sunrise</span>
          <input className="input" type="number" min={0} max={60} value={settings.legalDeerBefore} onChange={(e) => set({ legalDeerBefore: num(e.target.value) })} />
        </label>
        <label className="field">
          <span>Deer: after sunset</span>
          <input className="input" type="number" min={-60} max={60} value={settings.legalDeerAfter} onChange={(e) => set({ legalDeerAfter: num(e.target.value) })} />
        </label>
          </>
        ) : (
          <>
        <label className="field">
          <span>Turkey: before sunrise</span>
          <input className="input" type="number" min={0} max={60} value={settings.legalTurkeyBefore} onChange={(e) => set({ legalTurkeyBefore: num(e.target.value) })} />
        </label>
        <label className="field">
          <span>Turkey: after sunset</span>
          <input className="input" type="number" min={-600} max={60} value={settings.legalTurkeyAfter} onChange={(e) => set({ legalTurkeyAfter: num(e.target.value) })} />
        </label>
          </>
        )}
      </div>

      {settings.species === 'deer' && (
      <div className="row wrap">
        <label className="field grow">
          <span>Deer numbers</span>
          <select className="input" value={settings.herdDensity ?? ''} onChange={(e) => set({ herdDensity: (e.target.value || null) as typeof settings.herdDensity })}>
            <option value="">Not sure</option>
            <option value="low">Low</option>
            <option value="medium">Average</option>
            <option value="high">High</option>
          </select>
        </label>
        <label className="field grow">
          <span>Bucks vs. does</span>
          <select className="input" value={settings.buckDoeRatio ?? ''} onChange={(e) => set({ buckDoeRatio: (e.target.value || null) as typeof settings.buckDoeRatio })}>
            <option value="">Not sure</option>
            <option value="balanced">Fairly balanced</option>
            <option value="doe_heavy">Lots more does</option>
            <option value="buck_heavy">Lots of bucks</option>
          </select>
        </label>
      </div>
      )}

      {settings.species === 'turkey' && (
        <>
      <span className="small">Gobbling & roost</span>
      <div className="row wrap">
        <label className="field grow">
          <span>Local peak gobbling date</span>
          <input className="input" type="date" value={settings.gobblePeak ? `2026-${settings.gobblePeak}` : ''} onChange={(e) => set({ gobblePeak: e.target.value ? e.target.value.slice(5) : null })} />
        </label>
        <label className="field grow">
          <span>Birds usually roost to the</span>
          <select className="input" value={settings.roostDir ?? ''} onChange={(e) => set({ roostDir: (e.target.value || null) as typeof settings.roostDir })}>
            <option value="">Not sure</option>
            {COMPASS_8.map((d) => (
              <option key={d} value={d}>
                {FACING_NAME[d]}
              </option>
            ))}
          </select>
        </label>
        <label className="field grow">
          <span>About how far (yards)</span>
          <input className="input" type="number" min={0} max={2000} value={settings.roostYards ?? ''} onChange={(e) => set({ roostYards: e.target.value ? Number(e.target.value) : null })} />
        </label>
      </div>
        </>
      )}
    </Section>
  );
}

function DeleteAccount({ localOnly = false }: { localOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <button className="btn ghost danger small delete-account-btn" onClick={() => setOpen(true)}>
        {localOnly ? 'Erase everything on this phone' : 'Delete account'}
      </button>
    );
  return (
    <div className="card danger-zone">
      <h3>{localOnly ? 'Erase this phone' : 'Delete your account'}</h3>
      <p className="small">
        {localOnly
          ? 'This erases every place, stand, camera, photo, hunt and setting saved on this phone. It can’t be undone.'
          : 'This permanently deletes your HuntCoach account and everything in it: places, stands, cameras, trail-cam and hunt photos, bucks and gobblers, hunt logs, shot tracks, alerts and shared-place memberships. It can’t be undone.'}
      </p>
      <label className="field">
        <span>Type DELETE to confirm</span>
        <input className="input" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      {error && <p className="small warn-text">{error}</p>}
      <div className="row">
        <button
          className="btn danger-solid"
          disabled={typed.trim().toUpperCase() !== 'DELETE' || busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              if (localOnly) await eraseThisPhone();
              else await deleteAccount();
              location.reload();
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        >
          {busy ? 'Deleting…' : localOnly ? 'Erase everything' : 'Delete my account'}
        </button>
        <button className="btn ghost" onClick={() => setOpen(false)} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function Account({ lat, lon }: { lat: number | null; lon?: number | null }) {
  const { auth, email, signOut, settings, setSettings, localCount, importLocal, pendingSync, rows } = useData();
  const [importing, setImporting] = useState<string | null>(null);
  const rut = useRut(lat, lon ?? null);
  const auto = rut.info?.peak ?? null;
  const autoLabel = auto ? new Date(`2026-${auto}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—';

  return (
    <div className="account">
      <Section title="Account" summary={auth === 'signed-in' ? email : 'This phone only'}>
        {auth === 'signed-in' ? (
          <>
            <p className="small">
              Signed in as <strong>{email}</strong>
            </p>
            {localCount > 0 && (
              <div className="banner">
                {localCount} records are saved on this phone from before you signed in.{' '}
                <button
                  className="btn small primary"
                  disabled={!!importing}
                  onClick={async () => {
                    setImporting('Copying…');
                    try {
                      setImporting(`Copied ${await importLocal()} records to your account.`);
                    } catch (e) {
                      setImporting(`Copy failed: ${(e as Error).message}`);
                    }
                  }}
                >
                  Copy to my account
                </button>
                {importing && <div className="small">{importing}</div>}
              </div>
            )}
            <button
              className="btn"
              onClick={() => {
                if (pendingSync > 0 && !confirm(`${pendingSync} change${pendingSync === 1 ? " hasn't" : "s haven't"} synced yet. They stay on this phone and sync next time you sign in here. Sign out anyway?`)) return;
                signOut();
              }}
            >
              Sign out
            </button>
            <DeleteAccount />
          </>
        ) : (
          <>
            <p className="small muted">Accounts aren't switched on yet, so everything is saved on this phone only. AI photo identification also needs accounts. See SETUP.md in the project.</p>
            <DeleteAccount localOnly />
          </>
        )}
      </Section>

      <HowIHuntSection />
      <SeasonSection lat={lat} lon={lon ?? null} />
      <PlacesSection />
      <StandsSection currentPlaceId={savedPlaceFor(rows.places, lat != null && lon != null ? { lat, lon } : null)?.id ?? null} />
      <CamerasSection currentPlaceId={savedPlaceFor(rows.places, lat != null && lon != null ? { lat, lon } : null)?.id ?? null} />
      <AlertsSection />
      <ShareWithCrewSection />
      <AiUpgradeSection />

      <Section title="Forecast range" summary={`${settings.weeks} weeks`} hint="The first 16 days use the hourly weather forecast. Later days are scored on sun, moon, solunar, and season.">
        <div className="seg">
          {[2, 4, 6, 8].map((w) => (
            <button key={w} className={settings.weeks === w ? 'active' : ''} onClick={() => setSettings({ ...settings, weeks: w })}>
              {w} weeks
            </button>
          ))}
        </div>
      </Section>

      {settings.species === 'deer' && (
      <Section title="Rut timing" summary={rut.info ? `${rut.manual ? 'Your date' : rut.info.region}` : null} hint="Set automatically from public breeding data for your state and region. Enter a date only if you know your local peak breeding date better.">
        <RutCard info={rut.info} peak={rut.peak} manual={rut.manual} />
        <label className="field">
          <span>My own peak breeding date (optional)</span>
          <input
            className="input"
            type="date"
            value={settings.rutPeak ? `2026-${settings.rutPeak}` : ''}
            onChange={(e) => setSettings({ ...settings, rutPeak: e.target.value ? e.target.value.slice(5) : null })}
          />
        </label>
        {settings.rutPeak && (
          <button className="btn ghost small" onClick={() => setSettings({ ...settings, rutPeak: null })}>
            Use automatic dates{auto ? ` (${autoLabel})` : ''}
          </button>
        )}
      </Section>
      )}


      <Section title="How Huntability works">
        <p className="small">
          Each hour gets a 1–10 Huntability score from <em>activity</em> × <em>weather</em> × <em>season</em>. Activity covers time of day relative to sunrise and sunset, solunar periods, and moon phase. Weather covers barometric pressure and its trend, temperature against the historical normal (cold snaps and cold fronts are top deer triggers), wind, and precipitation. Season scales everything by rut phase or turkey breeding phase. A score of 8 or higher is a great time to be in the stand. Tap any hour to see the breakdown.
        </p>
        <p className="small muted">Legal shooting hours shown are typical. Always confirm your state's regulations.</p>
      </Section>
      <p className="legal-links small">
        <a href={`${isNative() ? WEB_URL : './'}privacy.html`} target="_blank" rel="noreferrer">
          Privacy policy
        </a>
        {' · '}
        <a href={`${isNative() ? WEB_URL : './'}support.html`} target="_blank" rel="noreferrer">
          Help & support
        </a>
      </p>
    </div>
  );
}
