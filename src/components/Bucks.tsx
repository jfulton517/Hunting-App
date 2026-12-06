import { usePlaceData } from '../lib/usePlaceData';
import { Fragment, useMemo, useState } from 'react';
import { useData } from '../lib/data/store';
import { newId, type AgeClass, type Deer, type Sighting } from '../lib/data/types';
import type { DayForecast } from '../lib/forecast';
import { distanceM } from '../lib/geo';
import { AGE_OPTIONS, ageLabel, classForAge, deerAge } from '../lib/maturity';
import { recommendForDeer } from '../lib/patterns';
import { plainDescription, reactivateDeer, retireDeer, retireNote, type RetireKind } from '../lib/retire';
import { huntability } from '../lib/scoring';
import { DAY, formatDay, formatTime } from '../lib/time';
import { useDeerAnalysis } from '../lib/useDeerAnalysis';
import { groupVisits } from '../lib/visits';
import { compass, type HourWeather } from '../lib/weather';
import { useDeletePhotos } from './Duplicates';
import { EditPhoto } from './EditPhoto';
import { Lightbox, Photo } from './Photo';
import { scoreColor, WindArrow } from './ui';

interface ForecastCtx {
  days: DayForecast[];
  wx: Map<number, HourWeather>;
  tz: string;
  place: { lat: number; lon: number; name: string };
}

const AGE_LABEL: Record<AgeClass, string> = { young: 'Young (1.5–2.5)', 'mid-age': 'Mid-age (3.5)', mature: 'Mature (4.5+)', unknown: 'Age unknown' };

function ago(t: number) {
  const d = Math.floor((Date.now() - t) / DAY);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

function DeerEditor({ deer, onDone }: { deer: Deer; onDone: () => void }) {
  const { save, remove, rows } = useData();
  const [d, setD] = useState(deer);
  const exists = rows.deer.some((x) => x.id === deer.id);
  return (
    <form
      className="card editor"
      onSubmit={async (e) => {
        e.preventDefault();
        await save('deer', d);
        onDone();
      }}
    >
      <input className="input" required placeholder="Name, e.g. Split G2 10-pt" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      <div className="seg">
        {(['buck', 'doe'] as const).map((s) => (
          <button type="button" key={s} className={d.sex === s ? 'active' : ''} onClick={() => setD({ ...d, sex: s })}>
            {s === 'buck' ? 'Buck' : 'Doe'}
          </button>
        ))}
      </div>
      <textarea className="input" rows={3} placeholder="Antlers and marks: e.g. split right G2, kicker off left brow, notched ear" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
      <div className="row">
        <input className="input" type="number" min={0} max={40} placeholder="Points" value={d.points ?? ''} onChange={(e) => setD({ ...d, points: e.target.value ? Number(e.target.value) : null })} />
        <select
          className="input"
          value={deerAge(d) ?? ''}
          onChange={(e) => {
            const age = e.target.value ? Number(e.target.value) : null;
            setD({ ...d, age_years: age, age_class: classForAge(age) });
          }}
        >
          <option value="">Age unknown</option>
          {AGE_OPTIONS.map((a) => (
            <option key={a} value={a}>
              {a >= 6.5 ? '6.5+ years' : `${a} years`}
              {a === 3.5 ? ' (mature)' : ''}
            </option>
          ))}
        </select>
      </div>
      <select className="input" value={d.status} onChange={(e) => {
          const status = e.target.value as Deer['status'];
          setD({ ...d, status, is_target: status === 'active' ? d.is_target : false });
        }}
      >
        <option value="active">Active</option>
        <option value="harvested">Harvested 🎉</option>
        <option value="gone">Not seen anymore</option>
      </select>
      <label className="toggle">
        <input type="checkbox" checked={d.is_target} disabled={d.status !== 'active'} onChange={(e) => setD({ ...d, is_target: e.target.checked })} /> Target buck
      </label>
      <div className="row">
        <button className="btn primary">Save</button>
        <button type="button" className="btn ghost" onClick={onDone}>
          Cancel
        </button>
        {exists && (
          <button
            type="button"
            className="btn ghost danger"
            onClick={async () => {
              if (!confirm(`Delete ${d.name}? His photos stay in your photo log.`)) return;
              for (const s of rows.sightings.filter((s) => s.deer_id === d.id)) await save('sightings', { ...s, deer_id: null });
              await remove('deer', d.id);
              onDone();
            }}
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}

function today() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

/** Take a deer off the list: harvested (by you or someone else), not seen anymore, or just not a target. */
function RetireSheet({ deer, onDone }: { deer: Deer; onDone: () => void }) {
  const { save } = useData();
  const [kind, setKind] = useState<RetireKind>('other');
  const [who, setWho] = useState('');
  const [date, setDate] = useState(today());
  const options: [RetireKind, string][] = [
    ['other', 'Someone else harvested him'],
    ['mine', 'I harvested him'],
    ['gone', "He's not around anymore"],
    ...(deer.is_target ? ([['untarget', 'Just take him off my targets']] as [RetireKind, string][]) : []),
  ];
  return (
    <form
      className="card editor retire"
      onSubmit={async (e) => {
        e.preventDefault();
        await save('deer', retireDeer(deer, kind, { who, date }));
        onDone();
      }}
    >
      <h3>What happened to {deer.name}?</h3>
      {options.map(([k, label]) => (
        <label key={k} className="toggle">
          <input type="radio" name="retire" checked={kind === k} onChange={() => setKind(k)} /> {label}
        </label>
      ))}
      {kind === 'other' && <input className="input" placeholder="Who? e.g. the neighbors" value={who} onChange={(e) => setWho(e.target.value)} />}
      {kind !== 'untarget' && (
        <label className="small">
          {kind === 'gone' ? 'Last seen around' : 'Date'}{' '}
          <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} />
        </label>
      )}
      <p className="small muted">
        {kind === 'untarget'
          ? 'He stays on your list and keeps his photos; he just loses the target star.'
          : 'He comes off your targets, top sits and alerts. His photos and history stay, and you can put him back anytime.'}
      </p>
      <div className="row">
        <button className="btn primary">Save</button>
        <button type="button" className="btn ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function DeerDetail({ deer, fc, onBack }: { deer: Deer; fc: ForecastCtx; onBack: () => void }) {
  const { rows, save } = useData();
  const [editing, setEditing] = useState(false);
  const [retiring, setRetiring] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const [editPhoto, setEditPhoto] = useState<Sighting | null>(null);
  const deletePhotos = useDeletePhotos();
  const { sightings, pattern, status } = useDeerAnalysis(deer, fc.place);

  const cams = rows.cameras.filter((c) => sightings.some((s) => s.camera_id === c.id));
  const far = cams.find((c) => c.lat != null && c.lon != null && distanceM(c.lat, c.lon, fc.place.lat, fc.place.lon) > 30000);
  const recs = useMemo(
    () => (pattern ? recommendForDeer({ deer, pattern, days: fc.days, wx: fc.wx, cameras: rows.cameras, stands: rows.stands.filter((x) => !x.place_id || cams.some((c) => !c.place_id || c.place_id === x.place_id)) }) : []),
    [deer, pattern, fc.days, fc.wx, rows.cameras, rows.stands, cams],
  );
  const ref = rows.sightings.find((s) => s.id === deer.reference_sighting_id) ?? sightings[sightings.length - 1];

  if (editing) return <DeerEditor deer={deer} onDone={() => setEditing(false)} />;
  const active = deer.status === 'active';
  const note = retireNote(deer);
  const desc = plainDescription(deer);

  return (
    <div className="deer-detail">
      <button className="btn ghost small" onClick={onBack}>
        ← All deer
      </button>
      <div className="card deer-head">
        {ref?.photo_path && <Photo path={ref.photo_path} alt={deer.name} className="deer-hero" onClick={() => setZoom(ref.photo_path!)} />}
        <div className="deer-title">
          <h2>
            {deer.name} {deer.is_target && <span className="target-star">★ Target</span>}
          </h2>
          <div className="small muted">
            {[deer.points ? `${deer.points} pts` : null, deerAge(deer) != null ? ageLabel(deerAge(deer)) : AGE_LABEL[deer.age_class]].filter(Boolean).join(' · ')}
          </div>
          {desc && <p className="small">{desc}</p>}
          {note && <p className="small retire-note">{note.startsWith('Harvested') ? '🎉 ' : ''}{note}</p>}
          <div className="row">
            {active ? (
              <>
                <button className={`btn small ${deer.is_target ? '' : 'primary'}`} onClick={() => save('deer', { ...deer, is_target: !deer.is_target })}>
                  {deer.is_target ? 'Remove target' : '★ Make target'}
                </button>
                <button className="btn small" onClick={() => setRetiring(true)}>
                  Harvested / gone
                </button>
              </>
            ) : (
              <button className="btn small" onClick={() => save('deer', reactivateDeer(deer))}>
                Put back on the list
              </button>
            )}
            <button className="btn small" onClick={() => setEditing(true)}>
              Edit
            </button>
          </div>
        </div>
      </div>

      {retiring && <RetireSheet deer={deer} onDone={() => setRetiring(false)} />}

      <section className="card">
        <h3>His pattern</h3>
        {status && <p className="small muted">{status}</p>}
        {pattern?.summary.map((line) => (
          <p key={line} className="small">
            {line}
          </p>
        ))}
        {pattern && pattern.cameras.length > 0 && (
          <p className="small">
            Cameras:{' '}
            {pattern.cameras
              .map((pc) => {
                const c = rows.cameras.find((x) => x.id === pc.cameraId);
                return `${c?.name ?? 'Unknown'} (${pc.n}${pc.daylight ? `, ${pc.daylight} daylight` : ''})`;
              })
              .join(', ')}
          </p>
        )}
        {pattern?.lastSeen && <p className="small muted">Last seen {ago(pattern.lastSeen)}.</p>}
      </section>

      {active && (
      <section className="card">
        <h3>Best chances to see him</h3>
        {far && <p className="small warn-text">His camera {far.name} is far from {fc.place.name}. Switch your location to that area for an accurate forecast.</p>}
        {recs.length === 0 ? (
          <p className="small muted">
            {pattern && pattern.confidence === 'none'
              ? 'Tag at least 3 photos of him to get recommendations.'
              : 'No recommendations yet. They need the hourly weather forecast to load.'}
          </p>
        ) : (
          recs.map((r, i) => (
            <div key={r.start} className="rec">
              <div className="rec-head">
                <span className="rank">#{i + 1}</span>
                <div className="rec-when">
                  <strong>{formatDay(r.start, fc.tz, { weekday: 'long' })}</strong>
                  <span>
                    {formatTime(r.start, fc.tz)} – {formatTime(r.end, fc.tz)}
                  </span>
                </div>
                <span className="rec-score" style={{ color: scoreColor(r.rating) }} title="How well this window matches his pattern and the conditions (1–10)">
                  {huntability(r.rating)}
                </span>
              </div>
              <div className="small">
                {r.windDeg != null && (
                  <span className="inline-wind">
                    <WindArrow deg={r.windDeg} size={12} /> {compass(r.windDeg)} wind
                  </span>
                )}
                {r.windDeg != null && ' · '}
                {r.camera ? `Near ${r.camera.name}. ` : ''}
                {r.setup}
              </div>
              <ul className="mini-highlights">
                {r.reasons.map((x) => (
                  <li key={x} className="good">
                    ▲ {x}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
        <p className="small muted">This rates how well each window's forecast matches the times and conditions he has shown up in before. It isn't a guarantee: mature bucks change patterns with hunting pressure and the rut.</p>
      </section>
      )}

      <section>
        <h3>
          Photos ({sightings.length}) · {groupVisits(sightings).length} separate sightings
        </h3>
        <div className="gallery">
          {[...sightings].reverse().map((s) => (
            <figure key={s.id} onClick={() => s.photo_path && setZoom(s.photo_path)}>
              <Photo path={s.photo_path} alt={deer.name} />
              <figcaption>
                <strong>{rows.cameras.find((c) => c.id === s.camera_id)?.name ?? ''}</strong>
                <span>
                  {formatDay(Date.parse(s.taken_at), fc.tz, { weekday: undefined })} {formatTime(Date.parse(s.taken_at), fc.tz)}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      {zoom && (
        <Lightbox
          path={zoom}
          onClose={() => setZoom(null)}
          onEdit={(() => {
            const z = rows.sightings.find((x) => x.photo_path === zoom);
            return z ? () => setEditPhoto(z) : undefined;
          })()}
          onDelete={(() => {
            const z = rows.sightings.find((x) => x.photo_path === zoom);
            return z ? () => deletePhotos([z]) : undefined;
          })()}
        />
      )}
      {editPhoto && <EditPhoto s={editPhoto} tz={fc.tz} fallback={fc.place} onClose={() => setEditPhoto(null)} onDelete={() => deletePhotos([editPhoto])} />}
    </div>
  );
}

export function Bucks({ fc, openId, onOpen }: { fc: ForecastCtx; openId: string | null; onOpen: (id: string | null) => void }) {
  const { rows } = useData();
  const [adding, setAdding] = useState<Deer | null>(null);
  const [show, setShow] = useState<'buck' | 'doe'>('buck');
  // Deer seen on this property's cameras (or every property).
  const here = usePlaceData(fc.place);
  const [everywhere, setEverywhere] = useState(false);
  const open = rows.deer.find((d) => d.id === openId);
  if (open) return <DeerDetail deer={open} fc={fc} onBack={() => onOpen(null)} />;
  if (adding) return <DeerEditor deer={adding} onDone={() => setAdding(null)} />;

  const stats = (d: Deer) => {
    const s = rows.sightings.filter((x) => x.deer_id === d.id && x.status === 'confirmed');
    const last = s.reduce((m, x) => Math.max(m, Date.parse(x.taken_at)), 0);
    return { n: groupVisits(s).length, photos: s.length, last, ref: rows.sightings.find((x) => x.id === d.reference_sighting_id) ?? s[s.length - 1] };
  };
  const pool = everywhere ? rows.deer : here.deer;
  const elsewhere = rows.deer.filter((d) => d.sex === show).length - here.deer.filter((d) => d.sex === show).length;
  const list = pool
    .filter((d) => d.sex === show)
    .map((d) => ({ d, ...stats(d) }))
    .sort((a, b) => Number(a.d.status !== 'active') - Number(b.d.status !== 'active') || Number(b.d.is_target) - Number(a.d.is_target) || b.last - a.last);
  const firstRetired = list.findIndex((x) => x.d.status !== 'active');
  const fresh = (d: Deer) => d.created_at && Date.now() - Date.parse(d.created_at) < 7 * DAY;

  return (
    <div className="bucks">
      <div className="section-head">
        <h2>{show === 'buck' ? 'Bucks' : 'Does'}</h2>
        <button className="btn small primary" onClick={() => setAdding({ id: newId(), name: '', sex: show, description: '', points: null, age_class: 'unknown', is_target: false, status: 'active', reference_sighting_id: null })}>
          + Add
        </button>
      </div>
      <div className="seg">
        <button className={show === 'buck' ? 'active' : ''} onClick={() => setShow('buck')}>
          Bucks
        </button>
        <button className={show === 'doe' ? 'active' : ''} onClick={() => setShow('doe')}>
          Does
        </button>
      </div>
      {(elsewhere > 0 || everywhere) && (
        <p className="small muted place-scope">
          {everywhere ? 'Showing every property.' : `Showing ${show}s seen on ${here.saved?.name ?? fc.place.name} cameras. ${elsewhere} more at other properties.`}{' '}
          <button className="btn ghost small" onClick={() => setEverywhere(!everywhere)}>
            {everywhere ? `Just ${here.saved?.name ?? fc.place.name}` : 'Show all'}
          </button>
        </p>
      )}
      {list.length === 0 && (
        <p className="muted small">No {show}s yet. Add trail-cam photos on the Trail Cam tab, and choose "+ New {show} from this photo" to start a profile.</p>
      )}
      {list.map(({ d, n, photos, last, ref }, i) => (
        <Fragment key={d.id}>
        {i === firstRetired && <h3 className="retired-head">Harvested &amp; gone</h3>}
        <button className={`card deer-card ${d.status !== 'active' ? 'inactive' : ''}`} onClick={() => onOpen(d.id)}>
          <Photo path={ref?.photo_path ?? null} alt={d.name} className="deer-thumb" />
          <div className="deer-card-main">
            <strong>
              {d.name} {d.is_target && <span className="target-star">★</span>} {fresh(d) && <span className="pill new">New</span>}
            </strong>
            <span className="small muted">{[d.points ? `${d.points} pts` : null, deerAge(d) != null ? ageLabel(deerAge(d)) : null, d.status !== 'active' ? (retireNote(d) ?? d.status) : null].filter(Boolean).join(' · ')}</span>
            <span className="small">
              {n} sighting{n === 1 ? '' : 's'}
              {photos > n ? ` (${photos} photos)` : ''}
              {last ? ` · last ${ago(last)}` : ''}
            </span>
          </div>
        </button>
        </Fragment>
      ))}
    </div>
  );
}
