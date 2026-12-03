import { usePlaceData } from '../lib/usePlaceData';
import { useMemo, useState } from 'react';
import { useData } from '../lib/data/store';
import { newId, type Deer } from '../lib/data/types';
import { estimateTurkeyAge, TURKEY_AGES, turkeyAgeLabel } from '../lib/species';
import { formatDay, formatTime } from '../lib/time';
import { recentGobbles, roosts, turkeyCamStats } from '../lib/turkeyScout';
import { compass } from '../lib/weather';
import { bearingDeg, distanceM } from '../lib/geo';
import { Photo } from './Photo';

const ago = (t: number) => {
  const d = Math.floor((Date.now() - t) / 86400e3);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

function GobblerEditor({ bird, onDone }: { bird: Deer; onDone: () => void }) {
  const { save, remove, rows } = useData();
  const [b, setB] = useState(bird);
  const exists = rows.deer.some((x) => x.id === bird.id);
  const est = estimateTurkeyAge(b.beard_in, b.spur_in);
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  return (
    <form
      className="card editor"
      onSubmit={async (e) => {
        e.preventDefault();
        await save('deer', { ...b, age_years: b.age_years ?? est, age_class: (b.age_years ?? est ?? 0) >= 3 ? 'mature' : 'unknown' });
        onDone();
      }}
    >
      <input className="input" required placeholder="Name, e.g. Ridge Longbeard" value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} />
      <div className="row">
        <label className="field grow">
          <span>Beard (in)</span>
          <input className="input" inputMode="decimal" value={b.beard_in ?? ''} onChange={(e) => setB({ ...b, beard_in: num(e.target.value) })} />
        </label>
        <label className="field grow">
          <span>Spurs (in)</span>
          <input className="input" inputMode="decimal" value={b.spur_in ?? ''} onChange={(e) => setB({ ...b, spur_in: num(e.target.value) })} />
        </label>
      </div>
      <div className="seg">
        {TURKEY_AGES.map((a) => (
          <button type="button" key={a.years} className={(b.age_years ?? est) === a.years ? 'active' : ''} onClick={() => setB({ ...b, age_years: a.years })}>
            {a.label}
          </button>
        ))}
      </div>
      {b.age_years == null && est != null && <p className="small muted">Estimated {turkeyAgeLabel(est).toLowerCase()} from {b.spur_in ? 'spurs' : 'beard'}.</p>}
      <textarea className="input" rows={2} placeholder="Notes: where he roosts, struts, how he answers calls" value={b.description} onChange={(e) => setB({ ...b, description: e.target.value })} />
      <select className="input" value={b.status} onChange={(e) => setB({ ...b, status: e.target.value as Deer['status'] })}>
        <option value="active">Still around</option>
        <option value="harvested">Harvested 🎉</option>
        <option value="gone">Not heard or seen lately</option>
      </select>
      <label className="toggle">
        <input type="checkbox" checked={b.is_target} onChange={(e) => setB({ ...b, is_target: e.target.checked })} /> Target bird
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
              if (!confirm(`Delete ${b.name}?`)) return;
              await remove('deer', b.id);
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

/** Turkey mode's version of the Bucks tab: scouting, named gobblers, and turkey activity on camera. */
export function Gobblers({ tz, place, onOpenMap }: { tz: string; place: { lat: number; lon: number }; onOpenMap: () => void }) {
  const { rows } = useData();
  const [editing, setEditing] = useState<Deer | null>(null);
  const tzOffsetMin = useMemo(() => {
    const d = new Date();
    return Math.round((new Date(d.toLocaleString('en-US', { timeZone: tz })).getTime() - new Date(d.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 60000);
  }, [tz]);
  // Gobblers seen on this property's cameras.
  const here = usePlaceData(place);
  const birds = here.deer.filter((d) => d.sex === 'tom');
  const roostList = roosts(rows.marks);
  const gobbles = recentGobbles(rows.marks);
  const struts = rows.marks.filter((m) => m.kind === 'strut' && Date.now() - Date.parse(m.t) < 30 * 86400e3);
  const cams = turkeyCamStats(here.sightings, Date.now(), 30, tzOffsetMin);
  const camName = (id: string) => rows.cameras.find((c) => c.id === id)?.name ?? 'Camera';
  if (editing) return <GobblerEditor bird={editing} onDone={() => setEditing(null)} />;

  const r0 = roostList[0];
  return (
    <div className="gobblers">
      <div className="section-head">
        <h2>Gobblers</h2>
        <button className="btn small primary" onClick={() => setEditing({ id: newId(), name: '', sex: 'tom', description: '', points: null, age_class: 'unknown', is_target: false, status: 'active', reference_sighting_id: null, beard_in: null, spur_in: null })}>
          + Add bird
        </button>
      </div>

      <section className="card">
        <h3>Scouting</h3>
        <dl className="cond-grid">
          <dt>🌲 Roost</dt>
          <dd>
            {r0
              ? `${r0.source === 'gobbles' ? 'Likely roost (from gobbles)' : 'Marked roost'} · ${Math.round(distanceM(place.lat, place.lon, r0.lat, r0.lon) * 1.09361)} yd ${compass(bearingDeg(place.lat, place.lon, r0.lat, r0.lon))} of your spot`
              : 'Not marked yet'}
          </dd>
          <dt>📣 Gobbles</dt>
          <dd>{gobbles.length ? `${gobbles.length} in the last week · last ${ago(Date.parse(gobbles[0].t))}` : 'None logged this week'}</dd>
          <dt>🦃 Strut zones</dt>
          <dd>{struts.length || 'None marked'}</dd>
        </dl>
        <button className="btn small" onClick={onOpenMap}>
          Mark roosts, gobbles & strut zones on the map ›
        </button>
        <p className="small muted">Tip: listen at dusk with an owl hoot to roost a bird, and mark the gobble direction from two spots. The map shows where the lines cross.</p>
      </section>

      <section className="card">
        <h3>Named birds</h3>
        {birds.length === 0 && <p className="small muted">Add the gobblers you're after (beard and spurs if you know them), or tag Tom/Jake photos on the Trail Cam tab and make a profile from a photo.</p>}
        {birds.map((b) => {
          const s = rows.sightings.filter((x) => x.deer_id === b.id && x.status === 'confirmed');
          const last = s.reduce((m, x) => Math.max(m, Date.parse(x.taken_at)), 0);
          const ref = rows.sightings.find((x) => x.id === b.reference_sighting_id) ?? s[s.length - 1];
          const age = b.age_years ?? estimateTurkeyAge(b.beard_in, b.spur_in);
          return (
            <button key={b.id} className={`card deer-card ${b.status !== 'active' ? 'inactive' : ''}`} onClick={() => setEditing(b)}>
              <Photo path={ref?.photo_path ?? null} alt={b.name} className="deer-thumb" />
              <div className="deer-card-main">
                <strong>
                  {b.name} {b.is_target && <span className="target-star">★</span>}
                </strong>
                <span className="small muted">
                  {[turkeyAgeLabel(age), b.beard_in ? `${b.beard_in}" beard` : null, b.spur_in ? `${b.spur_in}" spurs` : null, b.status !== 'active' ? b.status : null].filter(Boolean).join(' · ')}
                </span>
                <span className="small">{s.length ? `${s.length} photo${s.length === 1 ? '' : 's'} · last ${ago(last)}` : 'No photos yet'}</span>
              </div>
            </button>
          );
        })}
      </section>

      <section className="card">
        <h3>On camera (30 days)</h3>
        {cams.length === 0 ? (
          <p className="small muted">Tag trail-cam photos as Tom, Jake, Hen or Poults on the Trail Cam tab to see when and where birds show up.</p>
        ) : (
          cams.map((c) => {
            const best = (Object.entries(c.bins) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
            return (
              <div key={c.cameraId} className="list-row">
                <div>
                  <strong>{camName(c.cameraId)}</strong>
                  <div className="small muted">
                    {c.toms} tom{c.toms === 1 ? '' : 's'} · {c.jakes} jake{c.jakes === 1 ? '' : 's'} · {c.hens} hen{c.hens === 1 ? '' : 's'}
                    {best[1] ? ` · mostly ${best[0]}` : ''}
                    {c.last ? ` · last ${formatDay(c.last, tz)} ${formatTime(c.last, tz)}` : ''}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
