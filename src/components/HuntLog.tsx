import { HuntPhotoPicker, HuntPhotoStrip } from './HuntPhotos';
import { celebrateHarvest } from '../lib/celebrate';
import { useEffect, useMemo, useState } from 'react';
import { rutPeakFor } from '../lib/useRut';
import { useData } from '../lib/data/store';
import { newId, type Hunt, type HuntOutcome, type HuntTally } from '../lib/data/types';
import { cachedHistory } from '../lib/history';
import { forecastForHunt, huntHours, seenCount, summarizeHunts, type HuntResult, type HuntSummary } from '../lib/huntStats';
import { huntability } from '../lib/scoring';
import { DAY, epochToLocalInput, formatDay, formatTime, HOUR, zonedToEpoch } from '../lib/time';
import type { ForecastCtx } from './CameraInsights';
import { scoreColor } from './ui';

export const OUTCOME_LABEL: Record<HuntOutcome, string> = {
  none: 'No harvest',
  buck: 'Harvested a buck',
  doe: 'Harvested a doe',
  tom: 'Harvested a tom',
  hen: 'Harvested a hen',
  missed: 'Missed / wounded',
};

const TALLY_FIELDS: Record<'deer' | 'turkey', { key: keyof HuntTally; label: string }[]> = {
  deer: [
    { key: 'bucks', label: 'Bucks' },
    { key: 'does', label: 'Does' },
    { key: 'fawns', label: 'Fawns' },
  ],
  turkey: [
    { key: 'toms', label: 'Toms / jakes' },
    { key: 'hens', label: 'Hens' },
  ],
};

export function tallyText(h: Hunt): string {
  const singular: Record<string, string> = { bucks: 'buck', does: 'doe', fawns: 'fawn', toms: 'tom/jake', hens: 'hen' };
  const parts = TALLY_FIELDS[h.species]
    .filter((f) => (h.tally?.[f.key] ?? 0) > 0)
    .map((f) => {
      const n = h.tally![f.key]!;
      return `${n} ${n === 1 ? singular[f.key] : f.label.toLowerCase()}`;
    });
  if (parts.length) return parts.join(', ');
  const n = seenCount(h);
  return n ? `${n} seen` : 'None seen';
}

/** +/- counters for animals seen. */
export function TallyCounters({ species, tally, onChange }: { species: 'deer' | 'turkey'; tally: HuntTally; onChange: (t: HuntTally) => void }) {
  return (
    <div className="tally">
      {TALLY_FIELDS[species].map((f) => {
        const v = tally[f.key] ?? 0;
        return (
          <div key={f.key} className="tally-row">
            <span>{f.label}</span>
            <button type="button" className="btn small" aria-label={`One fewer ${f.label}`} disabled={v <= 0} onClick={() => onChange({ ...tally, [f.key]: v - 1 })}>
              −
            </button>
            <span className="tally-n">{v}</span>
            <button type="button" className="btn small" aria-label={`One more ${f.label}`} onClick={() => onChange({ ...tally, [f.key]: v + 1 })}>
              +
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Forecast vs. results for every finished hunt, scored with the weather that actually happened. */
export function useHuntSummary(fc: ForecastCtx | null): { summary: HuntSummary | null; scoring: boolean } {
  const { rows, settings } = useData();
  const [results, setResults] = useState<HuntResult[] | null>(null);
  const [scoring, setScoring] = useState(false);
  // Only hunts for the animal you're hunting now (deer mode vs. turkey mode).
  const finished = useMemo(() => rows.hunts.filter((h) => h.ended_at && h.species === settings.species), [rows.hunts, settings.species]);
  const sig = finished.map((h) => `${h.id}:${h.started_at}:${h.ended_at}:${h.species}:${JSON.stringify(h.tally ?? {})}:${h.events.length}:${h.stand_id}`).join('|');

  useEffect(() => {
    if (!fc || !finished.length) {
      setResults([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setScoring(true);
      const base = finished.map((h) => ({ hunt: h, hours: huntHours(h), seen: seenCount(h), perHour: huntHours(h) ? seenCount(h) / huntHours(h) : 0, forecast: null as number | null }));
      try {
        const start = Math.min(...finished.map((h) => Date.parse(h.started_at))) - DAY;
        const end = Math.min(Date.now(), Math.max(...finished.map((h) => Date.parse(h.ended_at!))) + HOUR);
        const hours = await cachedHistory(fc.place.lat, fc.place.lon, start, end);
        const weather = { timezone: fc.tz, hours, fetchedAt: Date.now() };
        for (const r of base) r.forecast = forecastForHunt(r.hunt, weather, fc.place.lat, fc.place.lon, rutPeakFor(fc.place.lat, fc.place.lon, settings.rutPeak));
      } catch {
        /* offline: show results without forecast scores */
      }
      if (!cancelled) {
        setResults(base);
        setScoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, settings.species, fc?.place.lat, fc?.place.lon, settings.rutPeak]);

  return { summary: results ? summarizeHunts(results) : null, scoring };
}

const isHarvestOutcome = (o: HuntOutcome | null | undefined) => o === 'buck' || o === 'doe' || o === 'tom' || o === 'hen';

/** Switch a hunt to the other animal, carrying the result over (buck ↔ tom, doe ↔ hen). Counts for both animals are kept. */
export function switchHuntSpecies(h: Hunt, species: 'deer' | 'turkey'): Hunt {
  if (h.species === species) return h;
  const map: Partial<Record<HuntOutcome, HuntOutcome>> = species === 'turkey' ? { buck: 'tom', doe: 'hen' } : { tom: 'buck', hen: 'doe' };
  const outcome = h.outcome ? map[h.outcome] ?? h.outcome : h.outcome;
  return { ...h, species, outcome };
}

/** Add or edit a hunt: your own past hunts, or another hunter's. */
function HuntForm({ hunt, tz, onDone }: { hunt: Hunt; tz: string; onDone: () => void }) {
  const { rows, save, remove, repo } = useData();
  const [h, setH] = useState<Hunt>({ ...hunt, tally: hunt.tally ?? {}, outcome: hunt.outcome ?? 'none', hunter: hunt.hunter ?? '', photos: hunt.photos ?? [] });
  // Pictures uploaded while editing (dropped if you cancel) and saved ones you removed (deleted when you save).
  const [added, setAdded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const cancel = () => {
    for (const p of added) void repo.deletePhoto(p).catch(() => {});
    onDone();
  };
  const [start, setStart] = useState(epochToLocalInput(Date.parse(hunt.started_at), tz));
  const [end, setEnd] = useState(hunt.ended_at ? epochToLocalInput(Date.parse(hunt.ended_at), tz) : '');
  const exists = rows.hunts.some((x) => x.id === hunt.id);
  const outcomes: HuntOutcome[] = h.species === 'turkey' ? ['none', 'tom', 'hen', 'missed'] : ['none', 'buck', 'doe', 'missed'];
  const s = zonedToEpoch(start, tz);
  const e = end ? zonedToEpoch(end, tz) : null;
  const invalid = s == null || (e != null && e <= s);

  return (
    <form
      className="card editor"
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (invalid) return;
        await save('hunts', { ...h, started_at: new Date(s!).toISOString(), ended_at: e ? new Date(e).toISOString() : h.ended_at ?? new Date(s! + 3 * HOUR).toISOString() });
        for (const p of removed) void repo.deletePhoto(p).catch(() => {});
        onDone();
        // A new harvest (logged now, or added when editing) gets the confetti and meat-care card.
        if (isHarvestOutcome(h.outcome) && (!exists || h.outcome !== hunt.outcome || h.species !== hunt.species)) {
          const where = rows.stands.find((x) => x.id === h.stand_id)?.name;
          celebrateHarvest({ species: h.species, label: [h.hunter?.trim() ? `${h.hunter.trim()}: ${OUTCOME_LABEL[h.outcome!].toLowerCase()}` : OUTCOME_LABEL[h.outcome!], where ? `at ${where}` : ''].filter(Boolean).join(' ') + '.' });
        }
      }}
    >
      <h3>{exists ? 'Edit hunt' : 'Log a hunt'}</h3>
      <label className="field">
        <span>Hunter</span>
        <input className="input" placeholder="Leave blank for you, or enter another hunter's name" value={h.hunter} onChange={(x) => setH({ ...h, hunter: x.target.value })} />
      </label>
      <span className="small">Animal hunted</span>
      <div className="seg">
        {(['deer', 'turkey'] as const).map((sp) => (
          <button type="button" key={sp} className={h.species === sp ? 'active' : ''} onClick={() => setH(switchHuntSpecies(h, sp))}>
            {sp === 'deer' ? '🦌 Deer' : '🦃 Turkey'}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Stand or spot</span>
        <select className="input" value={h.stand_id ?? ''} onChange={(x) => setH({ ...h, stand_id: x.target.value || null })}>
          <option value="">Not listed</option>
          {/* Grouped by property */}
          {[...rows.places.map((p) => ({ key: p.id, name: p.name, list: rows.stands.filter((st) => st.place_id === p.id) })), { key: 'none', name: 'No property', list: rows.stands.filter((st) => !st.place_id || !rows.places.some((p) => p.id === st.place_id)) }]
            .filter((g) => g.list.length)
            .map((g) => (
              <optgroup key={g.key} label={g.name}>
                {g.list.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </optgroup>
            ))}
        </select>
      </label>
      <div className="row wrap">
        <label className="field grow">
          <span>Started</span>
          <input className="input" type="datetime-local" required value={start} onChange={(x) => setStart(x.target.value)} />
        </label>
        <label className="field grow">
          <span>Ended</span>
          <input className="input" type="datetime-local" required value={end} onChange={(x) => setEnd(x.target.value)} />
        </label>
      </div>
      {invalid && end && <p className="small warn-text">The end time needs to be after the start.</p>}
      <span className="small">What did they see?</span>
      <TallyCounters species={h.species} tally={h.tally ?? {}} onChange={(tally) => setH({ ...h, tally })} />
      <label className="field">
        <span>Result</span>
        <select className="input" value={h.outcome} onChange={(x) => setH({ ...h, outcome: x.target.value as HuntOutcome })}>
          {outcomes.map((o) => (
            <option key={o} value={o}>
              {OUTCOME_LABEL[o]}
            </option>
          ))}
        </select>
      </label>
      <input className="input" placeholder="Notes (optional)" value={h.notes} onChange={(x) => setH({ ...h, notes: x.target.value })} />
      <span className="small">Pictures</span>
      <HuntPhotoPicker
        paths={h.photos ?? []}
        onAdd={(ps) => {
          setAdded((a) => [...a, ...ps]);
          setH((cur) => ({ ...cur, photos: [...(cur.photos ?? []), ...ps] }));
        }}
        onRemove={(p) => {
          setH((cur) => ({ ...cur, photos: (cur.photos ?? []).filter((x) => x !== p) }));
          if (added.includes(p)) {
            setAdded((a) => a.filter((x) => x !== p));
            void repo.deletePhoto(p).catch(() => {});
          } else setRemoved((r) => [...r, p]);
        }}
      />
      <div className="row wrap">
        <button className="btn primary" disabled={invalid}>
          Save
        </button>
        <button type="button" className="btn ghost" onClick={cancel}>
          Cancel
        </button>
        {exists && (
          <button
            type="button"
            className="btn ghost danger"
            onClick={async () => {
              if (!confirm('Delete this hunt? This can’t be undone.')) return;
              await remove('hunts', hunt.id);
              for (const p of [...(hunt.photos ?? []), ...added]) void repo.deletePhoto(p).catch(() => {});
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

/** All hunts on the property (yours and other hunters'), with edit/delete and forecast scores. */
export function HuntLog({ fc, summary, scoring }: { fc: ForecastCtx; summary: HuntSummary | null; scoring: boolean }) {
  const { rows, remove, save, settings, isMine, repo } = useData();
  const [editing, setEditing] = useState<Hunt | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [moved, setMoved] = useState<Hunt | null>(null);
  const finished = rows.hunts.filter((h) => h.ended_at && h.species === settings.species).sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
  const otherCount = rows.hunts.filter((h) => h.ended_at && h.species !== settings.species).length;
  const turkey = settings.species === 'turkey';
  const forecastFor = (id: string) => summary?.results.find((r) => r.hunt.id === id)?.forecast ?? null;
  const standName = (id: string | null) => rows.stands.find((s) => s.id === id)?.name;

  if (editing) return <HuntForm hunt={editing} tz={fc.tz} onDone={() => setEditing(null)} />;

  const blank = (): Hunt => {
    const end = Date.now();
    return { id: newId(), species: settings.species, stand_id: null, target_deer_id: null, started_at: new Date(end - 3 * HOUR).toISOString(), ended_at: new Date(end).toISOString(), events: [], notes: '', hunter: '', tally: {}, outcome: 'none' };
  };

  return (
    <section className="card hunt-log">
      <div className="section-head tight">
        <h3>{turkey ? 'Turkey hunts' : 'Deer hunts'}</h3>
        <button className="btn small primary" onClick={() => setEditing(blank())}>
          + Log a hunt
        </button>
      </div>
      <p className="small muted">Add your past hunts and other hunters' hunts on the property. The app compares what was seen with the forecast to learn which conditions and stands produce.</p>
      {finished.length === 0 && <p className="small muted">No {turkey ? 'turkey' : 'deer'} hunts yet.</p>}
      {otherCount > 0 && <p className="small muted">{otherCount} {turkey ? 'deer' : 'turkey'} hunt{otherCount === 1 ? ' is' : 's are'} logged under {turkey ? '🦌 deer' : '🦃 turkey'} mode.</p>}
      {moved && (
        <p className="small muted">
          Moved to {moved.species === 'turkey' ? '🦃 turkey' : '🦌 deer'} hunts.{' '}
          <button
            className="link"
            onClick={async () => {
              await save('hunts', switchHuntSpecies(moved, turkey ? 'turkey' : 'deer'));
              setMoved(null);
            }}
          >
            Undo
          </button>
        </p>
      )}
      {(showAll ? finished : finished.slice(0, 8)).map((h) => {
        const f = forecastFor(h.id);
        return (
          <div key={h.id} className="list-row hunt-row">
            <div>
              <strong>
                {h.hunter ? h.hunter : 'You'} · {standName(h.stand_id) ?? (h.species === 'turkey' ? 'Turkey hunt' : 'Deer hunt')}
              </strong>
              <div className="small muted">
                {formatDay(Date.parse(h.started_at), fc.tz)} · {formatTime(Date.parse(h.started_at), fc.tz)}–{formatTime(Date.parse(h.ended_at!), fc.tz)}
              </div>
              <div className="small">
                {tallyText(h)}
                {h.outcome && h.outcome !== 'none' ? ` · ${OUTCOME_LABEL[h.outcome]}` : ''}
              </div>
              <HuntPhotoStrip paths={h.photos ?? []} />
              {isMine(h) && (
                <button
                  className="link small"
                  onClick={async () => {
                    const next = switchHuntSpecies(h, turkey ? 'deer' : 'turkey');
                    await save('hunts', next);
                    setMoved(next);
                  }}
                >
                  Wrong animal? Move to {turkey ? '🦌 deer' : '🦃 turkey'}
                </button>
              )}
            </div>
            <div className="hunt-row-side">
              {f != null && (
                <span className="small" style={{ color: scoreColor(f) }} title="Forecast Huntability for the hours hunted">
                  {huntability(f)}
                </span>
              )}
              <button className="btn small" onClick={() => setEditing(h)}>
                Edit
              </button>
              <button
                className="btn small ghost danger"
                aria-label="Delete hunt"
                onClick={async () => {
                  if (!confirm('Delete this hunt? This can’t be undone.')) return;
                  await remove('hunts', h.id);
                  for (const p of h.photos ?? []) void repo.deletePhoto(p).catch(() => {});
                }}
              >
                🗑
              </button>
            </div>
          </div>
        );
      })}
      {finished.length > 8 && !showAll && (
        <button className="btn small ghost" onClick={() => setShowAll(true)}>
          Show all {finished.length} hunts
        </button>
      )}
      {scoring && <p className="small muted">Scoring past hunts against the weather they had…</p>}
    </section>
  );
}

/** How well the forecast matched what hunters saw, and which stands produce. */
export function ForecastReport({ summary }: { summary: HuntSummary | null }) {
  const { rows } = useData();
  if (!summary || summary.results.filter((r) => r.hours > 0).length === 0) return null;
  const standName = (id: string) => rows.stands.find((s) => s.id === id)?.name ?? 'Unknown stand';
  return (
    <section className="card">
      <h3>How the forecast is doing</h3>
      {summary.insights.map((t) => (
        <p key={t} className="small">
          {t}
        </p>
      ))}
      <table className="report">
        <thead>
          <tr>
            <th>Forecast</th>
            <th>Hunts</th>
            <th>Seen / hour</th>
          </tr>
        </thead>
        <tbody>
          {summary.bands.map((b) => (
            <tr key={b.label}>
              <td>{b.label}</td>
              <td>{b.hunts}</td>
              <td>{b.perHour != null ? b.perHour.toFixed(1) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {summary.stands.length > 0 && (
        <table className="report">
          <thead>
            <tr>
              <th>Stand</th>
              <th>Hunts</th>
              <th>Seen / hour</th>
            </tr>
          </thead>
          <tbody>
            {summary.stands.map((s) => (
              <tr key={s.standId}>
                <td>{standName(s.standId)}</td>
                <td>{s.hunts}</td>
                <td>{s.perHour.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="small muted">The coach now favors stands and setups where hunters actually see more game. This counts only after a few hunts, so one lucky sit doesn't swing it.</p>
    </section>
  );
}
