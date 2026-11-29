import { useState } from 'react';
import { useData } from '../lib/data/store';
import { useRegion } from '../lib/geoState';
import { ALL_STATES, CUSTOM_NAME, regsLink, sanitizeSeasonLookup, stateLabel, stateSettings, STATES, type CustomKind, type CustomSeason, type SeasonLookup } from '../lib/regs';
import { useOnline } from '../lib/useOnline';

const KINDS = Object.keys(CUSTOM_NAME) as CustomKind[];
const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Pick a state (detected from your location) and set its season dates: built in, typed in, or looked up with AI. */
export function SeasonEditor({ lat, lon }: { lat: number | null; lon: number | null }) {
  const { settings, setSettings, repo, auth } = useData();
  const online = useOnline();
  const region = useRegion(lat, lon);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [found, setFound] = useState<SeasonLookup | null>(null);
  const code = settings.stateCode;
  const builtIn = code ? STATES[code] : null;
  const list = settings.customSeasons ?? [];
  const setList = (next: CustomSeason[]) => setSettings({ ...settings, customSeasons: next });
  const canAi = auth === 'signed-in' && settings.aiTier !== 'off' && !!repo.researchSeasons;
  const detected = region?.state && ALL_STATES[region.state] ? region.state : null;
  const now = new Date();
  const seasonYear = now.getMonth() >= 6 ? `${now.getFullYear()}-${String(now.getFullYear() + 1).slice(2)}` : `${now.getFullYear() - 1}-${String(now.getFullYear()).slice(2)}`;

  const chooseState = (c: string) => setSettings({ ...settings, ...stateSettings(c), customSeasons: c === code ? list : [] });

  const lookup = async () => {
    if (!code) return;
    setBusy(true);
    setErr(null);
    setFound(null);
    try {
      const raw = await repo.researchSeasons!({ tier: settings.aiTier as 'basic' | 'pro', state: code, name: stateLabel(code) ?? code, year: seasonYear });
      const r = sanitizeSeasonLookup(raw);
      if (!r.seasons.length) throw new Error("Couldn't find official dates. Enter them from your state's hunting guide.");
      setFound(r);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="season-editor">
      <label className="field">
        <span>State</span>
        <select className="input" value={code ?? ''} onChange={(e) => (e.target.value ? chooseState(e.target.value) : setSettings({ ...settings, stateCode: null }))}>
          <option value="">Choose your state</option>
          {Object.entries(ALL_STATES).map(([c, st]) => (
            <option key={c} value={c}>
              {st.name}
            </option>
          ))}
        </select>
      </label>
      {detected && detected !== code && (
        <button className="btn small primary" onClick={() => chooseState(detected)}>
          📍 You're in {stateLabel(detected)}. Use it
        </button>
      )}

      {code && builtIn && (
        <p className="small muted">
          {builtIn.name} 2026–27 deer and 2027 spring turkey dates and legal hours are built in, from {builtIn.agency}.{' '}
          <a href={builtIn.url} target="_blank" rel="noreferrer">
            Confirm in the official guide
          </a>
          . Add your own dates below only to override them.
        </p>
      )}
      {code && !builtIn && (
        <p className="small muted">
          Add {stateLabel(code)}'s season dates so Top sits skips closed days and knows when gun season brings pressure.{' '}
          <a href={regsLink(code)} target="_blank" rel="noreferrer">
            Find the official dates
          </a>
          {canAi ? ', or look them up with AI.' : '.'}
        </p>
      )}

      {code && (
        <>
          <div className="season-list">
            {list.length === 0 && !builtIn && <p className="small warn-text">No season dates yet.</p>}
            {list.map((c, i) => (
              <div key={i} className="season-row">
                <select className="input" value={c.kind} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, kind: e.target.value as CustomKind } : x)))}>
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {CUSTOM_NAME[k]}
                    </option>
                  ))}
                </select>
                <input className="input" type="date" aria-label="Opens" value={c.start} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <input className="input" type="date" aria-label="Closes" value={c.end} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <button className="btn small ghost danger" aria-label="Remove season" onClick={() => setList(list.filter((_, j) => j !== i))}>
                  ✕
                </button>
                {c.kind === 'archery' && (
                  <label className="toggle small season-xbow">
                    <input type="checkbox" checked={c.crossbow !== false} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, crossbow: e.target.checked } : x)))} /> Crossbows allowed
                  </label>
                )}
                {c.note && <span className="small muted season-note">{c.note}</span>}
              </div>
            ))}
          </div>
          <div className="row wrap">
            <button className="btn small" onClick={() => setList([...list, { kind: list.some((x) => x.kind === 'archery') ? 'gun' : 'archery', start: '', end: '' }])}>
              + Add a season
            </button>
            {canAi && (
              <button className="btn small primary" disabled={busy || !online} onClick={lookup}>
                {busy ? 'Searching the regulations…' : `🔎 Look up ${stateLabel(code)} dates with AI`}
              </button>
            )}
          </div>
          {busy && <p className="small muted">This takes up to a minute.</p>}
          {err && <p className="small error">{err}</p>}
          {found && (
            <div className="card season-found">
              <strong>Found for {stateLabel(code)}:</strong>
              <ul className="small">
                {found.seasons.map((s, i) => (
                  <li key={i}>
                    {CUSTOM_NAME[s.kind]}: {fmt(s.start)} – {fmt(s.end)}
                    {s.kind === 'archery' && s.crossbow === false ? ' (no crossbows)' : ''}
                    {s.note ? `. ${s.note}` : ''}
                  </li>
                ))}
              </ul>
              {found.notes && <p className="small">{found.notes}</p>}
              {found.sources.length > 0 && (
                <ul className="sources small">
                  {found.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noreferrer">
                        {s.title}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              <p className="small warn-text">Found by AI from public sources. Check them against the links before you hunt.</p>
              <div className="row">
                <button
                  className="btn small primary"
                  onClick={() => {
                    const l = found.legal;
                    setSettings({
                      ...settings,
                      customSeasons: found.seasons,
                      legalDeerBefore: l.deerBefore ?? settings.legalDeerBefore,
                      legalDeerAfter: l.deerAfter ?? settings.legalDeerAfter,
                      legalTurkeyBefore: l.turkeyBefore ?? settings.legalTurkeyBefore,
                      legalTurkeyAfter: l.turkeyAfter ?? settings.legalTurkeyAfter,
                    });
                    setFound(null);
                  }}
                >
                  Use these dates
                </button>
                <button className="btn small ghost" onClick={() => setFound(null)}>
                  Discard
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
