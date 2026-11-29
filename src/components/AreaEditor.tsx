import { useState } from 'react';
import { areaAgeDays, rateArea, sanitizeArea, type AreaStats } from '../lib/area';
import { useData } from '../lib/data/store';
import type { SavedPlace } from '../lib/data/types';
import { useOnline } from '../lib/useOnline';

type NumKey = 'harvest' | 'antlered' | 'antlerless' | 'areaSqMi' | 'trendPct' | 'turkeyHarvest' | 'turkeyTrendPct';
const NUM_FIELDS: { key: NumKey; label: string; hint?: string }[] = [
  { key: 'harvest', label: 'Deer harvested', hint: 'County total, last season' },
  { key: 'antlered', label: 'Bucks (antlered)' },
  { key: 'antlerless', label: 'Does (antlerless)' },
  { key: 'areaSqMi', label: 'County size, sq mi' },
  { key: 'trendPct', label: 'Deer harvest change, %', hint: 'vs. last season, e.g. -8' },
  { key: 'turkeyHarvest', label: 'Spring turkeys harvested' },
  { key: 'turkeyTrendPct', label: 'Turkey harvest change, %' },
];

/** Public harvest data for the county around a hunting spot, entered by hand or looked up with AI. */
export function AreaEditor({ place, onClose }: { place: SavedPlace; onClose: () => void }) {
  const { save, repo, settings, auth } = useData();
  const online = useOnline();
  const [a, setA] = useState<AreaStats>(() => place.area ?? {});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const deer = rateArea(a, 'deer');
  const turkey = rateArea(a, 'turkey');
  const canAi = auth === 'signed-in' && settings.aiTier !== 'off' && !!repo.researchArea;
  const age = areaAgeDays(a);
  const searchQ = encodeURIComponent(`${a.county ? `${a.county} County` : place.name} ${a.state ?? ''} deer harvest by county`.trim());

  const lookup = async () => {
    setBusy(true);
    setErr(null);
    try {
      const raw = await repo.researchArea!({ tier: settings.aiTier as 'basic' | 'pro', lat: place.lat, lon: place.lon, name: place.name, county: a.county, state: a.state });
      const found = sanitizeArea(raw);
      // Keep anything the user typed that the lookup didn't find.
      const merged: AreaStats = { ...a };
      for (const [k, v] of Object.entries(found)) if (v != null && !(Array.isArray(v) && !v.length)) (merged as Record<string, unknown>)[k] = v;
      setA({ ...merged, by: 'ai', updatedAt: new Date().toISOString() });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const setNum = (k: NumKey, v: string) => setA({ ...a, [k]: v.trim() === '' ? null : Number(v.replace(/[,%\s]/g, '')) });

  return (
    <form
      className="card editor area-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        await save('places', { ...place, area: { ...sanitizeArea(a), updatedAt: a.updatedAt ?? new Date().toISOString(), by: a.by ?? 'manual' } });
        onClose();
      }}
    >
      <h3>Area harvest data · {place.name}</h3>
      <p className="small muted">
        What hunters took in this county last season, from your state wildlife agency's harvest report or local news. More deer per square mile, a rising harvest, and big-buck reports raise this spot's score by up to 15%; a die-off or falling harvest lowers it. The day's weather still matters most.
      </p>

      {canAi ? (
        <div className="row">
          <button type="button" className="btn primary small" disabled={busy || !online} onClick={lookup}>
            {busy ? 'Searching state reports and news…' : '🔎 Look it up with AI'}
          </button>
          {!online && <span className="small muted">Needs a signal</span>}
        </div>
      ) : (
        <p className="small muted">
          Turn on the AI upgrade (Account tab) to look this up automatically, or{' '}
          <a href={`https://www.google.com/search?q=${searchQ}`} target="_blank" rel="noreferrer">
            search for your county's harvest report
          </a>{' '}
          and type the numbers in.
        </p>
      )}
      {busy && <p className="small muted">This takes up to a minute.</p>}
      {err && <p className="error small">{err}</p>}

      <div className="row">
        <input className="input" placeholder="County" value={a.county ?? ''} onChange={(e) => setA({ ...a, county: e.target.value || null })} />
        <input className="input" placeholder="State" value={a.state ?? ''} onChange={(e) => setA({ ...a, state: e.target.value || null })} />
        <input className="input" placeholder="Season, e.g. 2025-26" value={a.season ?? ''} onChange={(e) => setA({ ...a, season: e.target.value || null })} />
      </div>
      <div className="area-grid">
        {NUM_FIELDS.map((f) => (
          <label key={f.key} className="small">
            {f.label}
            <input className="input" inputMode="decimal" placeholder={f.hint ?? ''} value={a[f.key] ?? ''} onChange={(e) => setNum(f.key, e.target.value)} />
          </label>
        ))}
      </div>
      <label className="small">Buck size reputation</label>
      <div className="seg">
        {([null, 'low', 'average', 'high'] as const).map((t) => (
          <button type="button" key={String(t)} className={(a.trophy ?? null) === t ? 'active' : ''} onClick={() => setA({ ...a, trophy: t })}>
            {t === null ? 'Unknown' : t === 'low' ? 'Small' : t === 'average' ? 'Average' : 'Big bucks'}
          </button>
        ))}
      </div>
      <label className="small">Disease</label>
      <div className="seg">
        {([null, 'none', 'cwd', 'ehd'] as const).map((t) => (
          <button type="button" key={String(t)} className={(a.disease ?? null) === t ? 'active' : ''} onClick={() => setA({ ...a, disease: t })}>
            {t === null ? 'Unknown' : t === 'none' ? 'None' : t === 'cwd' ? 'CWD zone' : 'EHD die-off'}
          </button>
        ))}
      </div>
      <textarea className="input" rows={3} placeholder="Notes (news, regulation changes, what locals report)" value={a.notes ?? ''} onChange={(e) => setA({ ...a, notes: e.target.value || null })} />

      {(deer || turkey) && (
        <div className="area-result">
          {deer && (
            <p>
              <strong>Deer area rating {deer.rating.toFixed(1)}/10</strong> ({deer.factor >= 1 ? '+' : ''}
              {Math.round((deer.factor - 1) * 100)}% to this spot's scores)
              <br />
              <span className="small muted">{deer.reasons.join(' · ')}</span>
            </p>
          )}
          {turkey && (
            <p>
              <strong>Turkey area rating {turkey.rating.toFixed(1)}/10</strong> ({turkey.factor >= 1 ? '+' : ''}
              {Math.round((turkey.factor - 1) * 100)}%)
              <br />
              <span className="small muted">{turkey.reasons.join(' · ')}</span>
            </p>
          )}
        </div>
      )}

      {!!a.sources?.length && (
        <div className="small">
          Sources:
          <ul className="sources">
            {a.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {a.by === 'ai' && <p className="small warn-text">Found by AI from public sources. Check the numbers against the links before relying on them.</p>}
      {age != null && age > 330 && <p className="small warn-text">This data is about a year old. Update it after your state releases the new season's harvest report (usually late winter or spring).</p>}

      <div className="row">
        <button className="btn primary">Save</button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        {place.area && (
          <button
            type="button"
            className="btn ghost danger"
            onClick={async () => {
              await save('places', { ...place, area: null });
              onClose();
            }}
          >
            Clear
          </button>
        )}
      </div>
    </form>
  );
}
