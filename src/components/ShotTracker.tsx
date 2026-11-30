import type { HitEvidence, Mark, MarkKind, Track } from '../lib/data/types';
import { formatTime } from '../lib/time';
import { EVIDENCE, MARK_INFO, nextSteps, summarizeTrack } from '../lib/tracking';
import { compass } from '../lib/weather';

const STEPS: { kind: MarkKind | 'direction'; label: string; gps: boolean; tap: boolean }[] = [
  { kind: 'shooter', label: 'Where I shot from', gps: true, tap: true },
  { kind: 'hit', label: 'Where the animal stood', gps: false, tap: true },
  { kind: 'direction', label: 'Direction it ran', gps: false, tap: true },
  { kind: 'arrow', label: 'Arrow / bolt found', gps: true, tap: true },
  { kind: 'blood', label: 'Blood', gps: true, tap: true },
  { kind: 'last_blood', label: 'Last blood (lost the trail)', gps: true, tap: true },
  { kind: 'recovered', label: 'Recovered!', gps: true, tap: true },
];

/** The shot-recovery panel under the map: step-by-step marks, wait timer, and what to do next. */
export function ShotTracker({
  track,
  marks,
  tz,
  picking,
  busy,
  onPick,
  onGps,
  onRunDir,
  onUpdate,
  onClose,
  onDelete,
}: {
  track: Track;
  marks: Mark[];
  tz: string;
  picking: string | null;
  busy: boolean;
  onPick: (kind: MarkKind | 'direction') => void;
  onGps: (kind: MarkKind, detail?: string) => void;
  onRunDir: (deg: number) => void;
  onUpdate: (t: Track) => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const s = summarizeTrack(track, marks);
  const steps = nextSteps(track, s);
  const done = (k: MarkKind | 'direction') => (k === 'direction' ? s.ranDeg != null : marks.some((m) => m.track_id === track.id && m.kind === k));
  const bloodCount = marks.filter((m) => m.track_id === track.id && m.kind === 'blood').length;
  return (
    <section className="card shot-tracker">
      <div className="section-head">
        <h3>🩸 {track.name}</h3>
        <button className="btn small ghost" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="small muted">Shot at {formatTime(Date.parse(track.shot_at), tz)}. {track.status === 'recovered' ? 'Recovered 🎉' : track.status === 'lost' ? 'Search ended.' : ''}</p>

      <div className="track-stats">
        {s.shotYards != null && (
          <div>
            <strong>{s.shotYards} yd</strong>
            <span className="small muted">shot</span>
          </div>
        )}
        {s.ranText && (
          <div>
            <strong>{s.ranText}</strong>
            <span className="small muted">ran</span>
          </div>
        )}
        {s.trail.length > 1 && (
          <div>
            <strong>{s.trailYards} yd</strong>
            <span className="small muted">trail</span>
          </div>
        )}
        {s.waitLeftMin > 0 && !s.recovered && (
          <div>
            <strong>{formatTime(s.trackAt, tz)}</strong>
            <span className="small muted">start tracking</span>
          </div>
        )}
      </div>

      <label className="field">
        <span>What did the arrow or hit site show?</span>
        <select className="input" value={track.evidence ?? 'unknown'} onChange={(e) => onUpdate({ ...track, evidence: e.target.value as HitEvidence })}>
          {(Object.keys(EVIDENCE) as HitEvidence[]).map((k) => (
            <option key={k} value={k}>
              {EVIDENCE[k].label}: {EVIDENCE[k].sign}
            </option>
          ))}
        </select>
      </label>

      <ul className="track-next small">
        {steps.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <div className="track-steps">
        {STEPS.map((st) => (
          <div key={st.kind} className={`track-step ${done(st.kind) ? 'done' : ''}`}>
            <span className="track-step-label">
              {st.kind === 'direction' ? '➜' : MARK_INFO[st.kind].icon} {st.label}
              {st.kind === 'blood' && bloodCount > 0 ? ` (${bloodCount})` : ''}
              {done(st.kind) && st.kind !== 'blood' ? ' ✓' : ''}
            </span>
            <span className="track-step-btns">
              {st.gps && (
                <button className="btn small" disabled={busy} onClick={() => onGps(st.kind as MarkKind)}>
                  📍 Here
                </button>
              )}
              {st.tap && (
                <button className={`btn small ${picking === st.kind ? 'primary' : ''}`} onClick={() => onPick(st.kind)}>
                  {picking === st.kind ? 'Tap map…' : 'Tap map'}
                </button>
              )}
            </span>
            {st.kind === 'direction' && (
              <div className="dir-grid">
                {['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((d, i) => (
                  <button key={d} className={`btn small ${s.ranText === d ? 'primary' : 'ghost'}`} disabled={!s.hit} onClick={() => onRunDir(i * 45)}>
                    {d}
                  </button>
                ))}
              </div>
            )}
            {st.kind === 'blood' && (
              <div className="row wrap">
                {['Heavy', 'Steady', 'Drops'].map((d) => (
                  <button key={d} className="btn small ghost" disabled={busy} onClick={() => onGps('blood', d.toLowerCase())}>
                    📍 {d}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {s.headingDeg != null && s.last && <p className="small">The blood trail heads {compass(s.headingDeg)}, {s.fromHitYards} yards from where he stood.</p>}
      <div className="row wrap">
        {track.status === 'open' && (
          <button className="btn small ghost" onClick={() => onUpdate({ ...track, status: 'lost' })}>
            End search (not found)
          </button>
        )}
        {track.status !== 'open' && (
          <button className="btn small ghost" onClick={() => onUpdate({ ...track, status: 'open' })}>
            Reopen
          </button>
        )}
        <button className="btn small ghost danger" onClick={onDelete}>
          Delete track
        </button>
      </div>
    </section>
  );
}
