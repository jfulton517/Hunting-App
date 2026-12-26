import { usePlaceData } from '../lib/usePlaceData';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { coach, scentTips, type CoachAdvice, type CoachInput, type Tip, type TipCategory } from '../lib/coach';
import { HuntPhotoPicker } from './HuntPhotos';
import { useData } from '../lib/data/store';
import { newId, type Hunt, type HuntEvent, type HuntEventKind, type HuntOutcome, type HuntTally } from '../lib/data/types';
import { load, save as saveLocal } from '../lib/storage';
import { DAY, formatTime, HOUR, MINUTE } from '../lib/time';
import { useDeerAnalysis } from '../lib/useDeerAnalysis';
import { prefsFromSettings } from '../lib/prefs';
import { placeKey } from '../lib/placeWeather';
import { huntingPressure } from '../lib/scoring';
import { useAppCached, useOnline } from '../lib/useOnline';
import { compass, compass8, COMPASS_8, hpaToInHg, type Compass8 } from '../lib/weather';
import { STRUCTURE_ICON, standStructure } from '../lib/wind';
import type { ForecastCtx } from './CameraInsights';
import { ForecastReport, HuntLog, OUTCOME_LABEL, TallyCounters, useHuntSummary } from './HuntLog';
import { WeaponTipsCard } from './WeaponTipsCard';
import { gearList } from '../lib/gear';
import { celebrateHarvest } from '../lib/celebrate';
import { SeasonRecap } from './SeasonRecap';
import { occupiedStands } from '../lib/sharing';
import { nearestRoost } from '../lib/turkeyScout';
import { WindCoach } from './WindCoach';
import { TurkeySetupCard } from './TurkeySetupCard';
import { WindArrow } from './ui';

const EVENT_LABEL: Record<HuntEventKind, string> = {
  saw_buck: 'Saw a buck',
  saw_doe: 'Saw does',
  saw_target: 'Saw my target',
  buck_hung_up: 'Hung up',
  heard_gobble: 'Heard a gobble',
  saw_turkey: 'Saw turkeys',
  called: 'Called',
  bumped: 'Bumped deer',
  moved: 'Moved stands',
  shot: 'Heard a shot',
  harvest: 'Harvest!',
};

const CATEGORY_LABEL: Partial<Record<TipCategory, string>> = {
  scent: 'Scent control',
  attractant: 'Attractants & scents',
  decoy: 'Decoys',
  wind: 'Wind & thermals',
  stand: 'Stand strategy',
  calling: 'Calling for this herd',
  safety: 'Safety',
  bow: 'Your weapon',
};

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Keep the phone screen on during the hunt (where supported). */
function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: { release(): Promise<void> } | null = null;
    const acquire = async () => {
      try {
        lock = await (navigator as Navigator & { wakeLock: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock.request('screen');
      } catch {
        /* battery saver or not allowed */
      }
    };
    acquire();
    const onVis = () => document.visibilityState === 'visible' && acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, [enabled]);
}

function countdown(ms: number) {
  if (ms <= 0) return 'now';
  const m = Math.ceil(ms / MINUTE);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

/** Small tab strip that stays at the top of the Hunt screen while scrolling. */
function CoachTabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (t: T) => void; tabs: [T, string][] }) {
  return (
    <div className="seg coach-tabs">
      {tabs.map(([k, label]) => (
        <button
          key={k}
          className={value === k ? 'active' : ''}
          onClick={() => {
            onChange(k);
            window.scrollTo({ top: 0 });
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function TipGroups({ tips }: { tips: Tip[] }) {
  const groups = new Map<TipCategory, string[]>();
  for (const t of tips) {
    if (t.category === 'now') continue;
    if (!groups.has(t.category)) groups.set(t.category, []);
    if (!groups.get(t.category)!.includes(t.text)) groups.get(t.category)!.push(t.text);
  }
  return (
    <>
      {[...groups.entries()].map(([cat, list]) => (
        <details key={cat} className="card tip-group" open={cat === 'stand'}>
          <summary>
            <h3>{CATEGORY_LABEL[cat] ?? cat}</h3>
          </summary>
          <ul>
            {list.map((t) => (
              <li key={t} className="small">
                {t}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}

function situationText(a: CoachAdvice, input: CoachInput, standName: string | null, targetName: string | null): string {
  const w = input.wx.get(Math.floor(input.now / HOUR) * HOUR);
  const lines = [
    `Species: ${input.species}. Local time: ${formatTime(input.now, input.tz)}. Phase: ${a.phase.label}. Season: ${input.day.phase.name}.`,
    `Sunrise ${formatTime(input.day.sun.sunrise, input.tz)}, sunset ${formatTime(input.day.sun.sunset, input.tz)}. Moon: ${input.day.moon.name}.`,
    w ? `Weather now: ${Math.round(w.tempF)}°F, wind ${compass(w.windDirDeg)} ${Math.round(w.windMph)} mph (gusts ${Math.round(w.gustMph)}), pressure ${hpaToInHg(w.pressureHpa).toFixed(2)} inHg, ${w.cloudCover}% clouds, precip ${w.precipIn} in/hr.` : 'Weather: unknown.',
    standName ? `Hunter is in: ${standName}${input.stand?.winds.length ? ` (good winds: ${input.stand.winds.join(', ')})` : ''}.` : 'No stand chosen.',
    targetName ? `Target buck: ${targetName}. ${input.target?.pattern.summary.join(' ')}` : '',
    `Coach says: ${a.headline} Calling plan: ${a.calling.technique}.`,
    a.alerts.length ? `Alerts: ${a.alerts.map((x) => x.text).join(' ')}` : '',
    input.events.length ? `Logged this hunt: ${input.events.map((e) => `${formatTime(e.t, input.tz)} ${EVENT_LABEL[e.kind]}`).join('; ')}.` : 'Nothing logged yet.',
  ];
  return lines.filter(Boolean).join('\n');
}

function AskCoach({ advice, input, standName, targetName }: { advice: CoachAdvice; input: CoachInput; standName: string | null; targetName: string | null }) {
  const { repo, settings, auth } = useData();
  const online = useOnline();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ q: string; a: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  if (auth !== 'signed-in' || settings.aiTier === 'off' || !repo.askCoach)
    return (
      <section className="card">
        <h3>Ask the coach</h3>
        <p className="small muted">Ask the AI coach anything mid-hunt, like "buck hung up at 80 yards, what now?" This is part of the optional AI upgrade (Account tab): well under a penny per question on Basic, and a few cents on Pro.</p>
      </section>
    );
  if (!online)
    return (
      <section className="card">
        <h3>Ask the coach</h3>
        <p className="small muted">📵 No signal. The AI coach needs a connection. Everything else on this screen keeps working offline.</p>
      </section>
    );
  const ask = async (question: string) => {
    setBusy(true);
    setError(null);
    try {
      const answer = await repo.askCoach!({ tier: settings.aiTier as 'basic' | 'pro', question, situation: situationText(advice, input, standName, targetName), history });
      setHistory((h) => [...h, { q: question, a: answer }]);
      setQ('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <h3>Ask the coach</h3>
      {history.map((h, i) => (
        <div key={i} className="qa">
          <p className="small q">You: {h.q}</p>
          <p className="small a">{h.a}</p>
        </div>
      ))}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) ask(q.trim());
        }}
      >
        <input className="input" placeholder="e.g. Buck hung up at 80 yards. What now?" value={q} onChange={(e) => setQ(e.target.value)} disabled={busy} />
        <button className="btn primary" disabled={busy || !q.trim()}>
          {busy ? '…' : 'Ask'}
        </button>
      </form>
      <div className="chips">
        {(input.species === 'deer'
          ? ['Should I rattle now?', 'Should I move stands?', 'Where should I hang my scent wicks?', "Deer are blowing at me. What now?"]
          : ['He gobbles but won\'t come', 'Should I move closer?', 'Where do I put my decoy?']
        ).map((s) => (
          <button key={s} type="button" disabled={busy} onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      {error && <p className="small warn-text">{error}</p>}
    </section>
  );
}

/** Checklist so the hunter knows the coach will work with no cell service. */
function OfflineReady({ fc }: { fc: ForecastCtx }) {
  const { auth, savedAt, pendingSync, rows } = useData();
  const appCached = useAppCached();
  const now = Date.now();
  const lastHour = Math.max(0, ...[...fc.wx.keys()]);
  const forecastOk = !!fc.fetchedAt && lastHour > now + 12 * HOUR;
  const dataOk = auth === 'none' || !!savedAt;
  const items: { ok: boolean | null; text: string }[] = [
    { ok: appCached, text: appCached ? 'App saved on this phone' : appCached === null ? 'Checking app storage…' : 'App not saved for offline yet. Open it once from your home screen with signal.' },
    {
      ok: forecastOk,
      text: fc.fetchedAt
        ? `Hourly forecast saved ${formatTime(fc.fetchedAt, fc.tz)} (${new Date(fc.fetchedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}), covering through ${new Date(lastHour).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
        : 'No forecast saved yet. Open the Forecast tab once with signal.',
    },
    { ok: dataOk, text: `${rows.stands.length} stand${rows.stands.length === 1 ? '' : 's'}, ${rows.deer.length} deer, and your settings are saved on this phone` },
  ];
  if (pendingSync > 0) items.push({ ok: null, text: `${pendingSync} change${pendingSync === 1 ? '' : 's'} waiting to sync` });
  return (
    <section className="card">
      <h3>Ready for no service?</h3>
      {items.map((it) => (
        <div key={it.text} className="small ready-row">
          <span className={it.ok ? 'ok-text' : it.ok === false ? 'warn-text' : 'muted'}>{it.ok ? '✓' : it.ok === false ? '!' : '•'}</span> {it.text}
        </div>
      ))}
      <p className="small muted">Open the app at home or in camp while you have signal, so the latest forecast is saved. In the woods, the coach, calling timer, stand advice, and hunt log all work offline, and your log syncs when you're back in service.</p>
    </section>
  );
}

export function HuntCoach({ fc }: { fc: ForecastCtx | null }) {
  const { rows, settings, save, partnerHunts, repo } = useData();
  const species = settings.species;
  const active = rows.hunts.filter((h) => !h.ended_at).sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0] ?? null;
  const now = useNow(active ? 20_000 : 60_000);
  // Stands, cameras and deer at the property you're hunting.
  const here = usePlaceData(fc?.place);
  const placeStands = here.stands;
  const [standPick, setStandId] = useState<string | null>(() => active?.stand_id ?? load<string | null>('coach:stand', null));
  // A stand picked at another property doesn't carry over.
  const standId = active ? active.stand_id : placeStands.some((s) => s.id === standPick) ? standPick : null;
  const targets = here.deer.filter((d) => d.sex === 'buck' && d.status === 'active').sort((a, b) => Number(b.is_target) - Number(a.is_target));
  const [targetPick, setTargetId] = useState<string | null>(() => active?.target_deer_id ?? targets[0]?.id ?? null);
  const targetId = active ? active.target_deer_id : targets.some((d) => d.id === targetPick) ? targetPick : targets[0]?.id ?? null;
  const [keepOn, setKeepOn] = useState(() => load('coach:keepOn', true));
  const [red, setRed] = useState(() => load('coach:red', false));
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [endNotes, setEndNotes] = useState('');
  const [ptab, setPtab] = useState<'plan' | 'wind' | 'tips' | 'log'>('plan');
  const [ltab, setLtab] = useState<'now' | 'wind' | 'tips' | 'log'>('now');
  const [shotPick, setShotPick] = useState(false);
  useWakeLock(!!active && keepOn);
  // Latest live hunt, so a picture that finishes uploading doesn't overwrite newer events.
  const activeRef = useRef(active);
  activeRef.current = active;

  const online = useOnline();
  // Stands a hunting partner is sitting in right now (shared places).
  const occupied = useMemo(() => occupiedStands(partnerHunts, now), [partnerHunts, now]);
  const huntSpecies = active?.species ?? species;
  const stand = rows.stands.find((s) => s.id === (active?.stand_id ?? standId)) ?? null;
  const targetDeer = rows.deer.find((d) => d.id === (active?.target_deer_id ?? targetId)) ?? null;
  const { pattern } = useDeerAnalysis(huntSpecies === 'deer' ? targetDeer : null, fc?.place ?? null);

  const { summary, scoring } = useHuntSummary(fc);
  const standStats = useMemo(() => new Map((summary?.stands ?? []).map((x) => [x.standId, x])), [summary]);
  const [outcome, setOutcome] = useState<HuntOutcome>('none');
  const day = fc ? fc.days.find((d) => now >= d.midnight && now < d.midnight + DAY) ?? fc.days[0] : null;
  const input: CoachInput | null = useMemo(
    () =>
      fc && day
        ? {
            species: huntSpecies,
            now,
            startedAt: active ? Date.parse(active.started_at) : null,
            day,
            wx: fc.wx,
            stand,
            stands: placeStands,
            cameras: here.cameras,
            target: huntSpecies === 'deer' && targetDeer && pattern && pattern.confidence !== 'none' ? { deer: targetDeer, pattern } : null,
            events: active?.events ?? [],
            tz: fc.tz,
            standStats,
            hunts: rows.hunts.filter((h) => h.ended_at),
            sightings: rows.sightings,
            herd: { density: settings.herdDensity, ratio: settings.buckDoeRatio },
            roost: (() => {
              // A roost marked (or triangulated from gobbles) on the map beats the general setting.
              const from = stand && stand.lat != null && stand.lon != null ? { lat: stand.lat, lon: stand.lon } : fc.place;
              const r = nearestRoost(rows.marks, from.lat, from.lon, now);
              if (r) return { dir: compass8(r.dirDeg), yards: r.yards };
              return settings.roostDir ? { dir: settings.roostDir, yards: settings.roostYards } : null;
            })(),
            profile: {
              weapon: huntSpecies === 'deer' ? settings.deerWeapon : settings.turkeyWeapon,
              methods: huntSpecies === 'deer' ? settings.deerMethods : settings.turkeyMethods,
              skill: settings.callingSkill,
              scent: settings.scentControl,
              maxShotYards: settings.maxShotYards,
            },
            pressureNote: huntSpecies === 'deer' ? huntingPressure(now, { ...prefsFromSettings(settings, rows.places.find((p) => placeKey(p) === placeKey(fc.place))?.land), tz: fc.tz }).label : null,
          }
        : null,
    [fc, day, huntSpecies, now, active, stand, placeStands, here.cameras, rows.hunts, rows.sightings, rows.places, rows.marks, settings, targetDeer, pattern, standStats],
  );
  const advice = useMemo(() => (input ? coach(input) : null), [input]);

  // Buzz once for each new important alert (Android; iPhones ignore vibration from web apps).
  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (!advice || !active) return;
    const fresh = advice.alerts.filter((a) => a.level !== 'info' && !seen.current.has(a.id));
    fresh.forEach((a) => seen.current.add(a.id));
    if (fresh.length && 'vibrate' in navigator) navigator.vibrate?.([180, 90, 180]);
  }, [advice, active]);

  if (!fc || !day || !input || !advice) return <div className="banner">Loading the forecast for the coach…</div>;

  const log = async (kind: HuntEventKind, extra: Partial<HuntEvent> = {}) => {
    if (!active) return;
    const tally: HuntTally = { ...(active.tally ?? {}) };
    if (kind === 'saw_buck' || kind === 'saw_target') tally.bucks = (tally.bucks ?? 0) + 1;
    if (kind === 'saw_doe') tally.does = (tally.does ?? 0) + 1;
    await save('hunts', { ...active, tally, events: [...active.events, { t: Date.now(), kind, standId: active.stand_id, ...extra }] });
    if (kind === 'harvest') celebrateHarvest({ species: huntSpecies, label: stand ? `Logged at ${stand.name}.` : undefined });
  };
  const startHunt = async () => {
    const h: Hunt = { id: newId(), species, stand_id: standId, target_deer_id: species === 'deer' ? targetId : null, started_at: new Date().toISOString(), ended_at: null, events: [], notes: '', hunter: '', tally: {}, outcome: 'none' };
    setOutcome('none');
    saveLocal('coach:stand', standId);
    await save('hunts', h);
  };

  // ------------------------------------------------------------------ planning
  if (!active) {
    const prep = scentTips(species, advice.wind?.mph ?? null);
    return (
      <div className="coach">
        <CoachTabs
          value={ptab}
          onChange={setPtab}
          tabs={[
            ['plan', 'Plan'],
            ['wind', species === 'deer' ? 'Wind' : 'Setup'],
            ['tips', 'Tips'],
            ['log', 'Log'],
          ]}
        />

        {ptab === 'plan' && (
          <>
            <section className="card compact-card">
              <h3>Today: {advice.phase.label}</h3>
              <p className="small">{advice.headline}</p>
              {advice.wind && (
                <p className="small inline-wind">
                  <WindArrow deg={advice.wind.deg} size={14} /> Wind {compass(advice.wind.deg)} {Math.round(advice.wind.mph)} mph
                  {species === 'deer' && (
                    <button className="link small" onClick={() => setPtab('wind')}>
                      Scent & compass ›
                    </button>
                  )}
                </p>
              )}
              {advice.approach && <p className="small muted">🚶 {advice.approach}</p>}
            </section>

            {(species === 'deer' || placeStands.length > 0) && (
              <section className="card compact-card">
                <h3>{species === 'turkey' ? 'Blind or setup (optional)' : 'Choose your stand'}</h3>
                {placeStands.length === 0 && <p className="small muted">No stands or blinds saved at {fc?.place.name ?? 'this property'} yet. Add them on Forecast → Map (they're saved to this property) or in the Scout tab.</p>}
                {advice.stands.map((o, i) => (
                  <label key={o.stand.id} className={`stand-pick compact ${standId === o.stand.id ? 'active' : ''}`}>
                    <input type="radio" name="stand" checked={standId === o.stand.id} onChange={() => setStandId(o.stand.id)} />
                    <span>
                      <strong>
                        {species === 'deer' ? (o.ok ? '✓ ' : '✗ ') : ''}
                        {o.stand.name} {species === 'deer' && i === 0 && o.ok && !occupied.has(o.stand.id) && <span className="pill phase">Best now</span>}
                        {occupied.has(o.stand.id) && <span className="pill partner">🔴 Partner here</span>}
                      </strong>
                      {species === 'deer' && (standId === o.stand.id || !o.ok) && <span className={`small ${o.ok ? 'muted' : 'warn-text'}`}>{o.why}</span>}
                    </span>
                  </label>
                ))}
                {species === 'deer' && targets.length > 0 && (
                  <label className="field">
                    <span>Hunting for</span>
                    <select className="input" value={targetId ?? ''} onChange={(e) => setTargetId(e.target.value || null)}>
                      <option value="">Any buck</option>
                      {targets.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {d.is_target ? ' ★' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </section>
            )}

            {(() => {
              const weapon = species === 'deer' ? settings.deerWeapon : settings.turkeyWeapon;
              const gear = gearList({
                weapon,
                species,
                methods: species === 'deer' ? settings.deerMethods : settings.turkeyMethods,
                gunSeason: species === 'deer' && huntingPressure(now, { ...prefsFromSettings(settings), tz: fc.tz }).gun,
                standKind: stand?.kind ?? null,
                cold: (fc.wx.get(Math.floor(now / HOUR) * HOUR)?.tempF ?? 60) < 40,
              });
              const list = [...gear.map((g) => ({ category: g.group, text: g.text })), ...(species === 'deer' ? prep.map((t) => ({ category: 'Scent' as const, text: t.text })) : [])];
              const n = list.filter((t) => checked[t.text]).length;
              return (
                <details className="card compact-card checklist">
                  <summary>
                    <h3>Before you go</h3>
                    <span className={`small ${n === list.length ? 'ok-text' : 'muted'}`}>
                      {n}/{list.length} done
                    </span>
                  </summary>
                  {list.map((t, i) => (
                    <Fragment key={t.text}>
                      {(i === 0 || list[i - 1].category !== t.category) && <div className="check-group">{t.category}</div>}
                      <label className="check small">
                      <input type="checkbox" checked={!!checked[t.text]} onChange={(e) => setChecked({ ...checked, [t.text]: e.target.checked })} /> {t.text}
                    </label>
                    </Fragment>
                  ))}
                </details>
              );
            })()}

            <div className="sticky-start">
              <button className="btn primary block big-btn" onClick={startHunt}>
                ▶ Start hunt{stand ? ` at ${stand.name}` : ''}
              </button>
              <p className="small muted center">Start when you're set up. The coach updates every 20 seconds.</p>
            </div>
          </>
        )}

        {ptab === 'wind' && (species === 'deer' ? <WindCoach day={day} wx={fc.wx} tz={fc.tz} place={fc.place} /> : <TurkeySetupCard day={day} wx={fc.wx} place={fc.place} stand={stand} />)}

        {ptab === 'tips' && (
          <>
            <WeaponTipsCard species={species} phaseKey={day.phase.key} phaseName={day.phase.name} initialOpen />
            <OfflineReady fc={fc} />
          </>
        )}

        {ptab === 'log' && (
          <>
            <SeasonRecap summary={summary} tz={fc.tz} />
            <ForecastReport summary={summary} />
            <HuntLog fc={fc} summary={summary} scoring={scoring} />
          </>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------------ live hunt
  const startedAt = Date.parse(active.started_at);
  const nowTips = advice.tips.filter((t) => t.category === 'now');
  const quick: HuntEventKind[] =
    huntSpecies === 'deer'
      ? ['saw_doe', 'saw_buck', ...(targetDeer ? (['saw_target'] as const) : []), 'buck_hung_up', 'bumped', 'harvest']
      : ['heard_gobble', 'saw_turkey', 'buck_hung_up', 'harvest'];
  const callIn = advice.calling.nextAt != null ? advice.calling.nextAt - now : null;
  const w = fc.wx.get(Math.floor(now / HOUR) * HOUR);
  const w3 = fc.wx.get(Math.floor(now / HOUR) * HOUR - 3 * HOUR);

  return (
    <div className={`coach live ${red ? 'red-mode' : ''}`}>
      <CoachTabs
        value={ltab}
        onChange={setLtab}
        tabs={[
          ['now', 'Now'],
          ['wind', huntSpecies === 'deer' ? 'Wind' : 'Setup'],
          ['tips', 'Tips'],
          ['log', 'Log / End'],
        ]}
      />

      <div className="live-head">
        <div className="live-top">
          <div className="live-phase">
            <div className="phase-label">{advice.phase.label}</div>
            <div className="small muted live-elapsed">{now - startedAt < MINUTE ? 'just started' : `${countdown(now - startedAt)} in`}</div>
          </div>
          <div className="clock">
            {formatTime(now, fc.tz)}
            {!online && <div className="small muted offline-tag">📵 offline</div>}
          </div>
        </div>
        <div className="live-stand">
            <select
              className="stand-switch"
              aria-label="Change stand or blind"
              value={active.stand_id ?? ''}
              onChange={async (e) => {
                const id = e.target.value || null;
                if (id === active.stand_id) return;
                saveLocal('coach:stand', id);
                setStandId(id);
                await save('hunts', { ...active, stand_id: id, events: [...active.events, { t: Date.now(), kind: 'moved', standId: id }] });
              }}
            >
              <option value="">{huntSpecies === 'turkey' ? 'Turkey setup (no stand)' : 'No stand'}</option>
              {advice.stands.map((o) => (
                <option key={o.stand.id} value={o.stand.id}>
                  {STRUCTURE_ICON[standStructure(o.stand)]} {o.stand.name}
                  {huntSpecies === 'deer' ? (o.windOk ? ' ✓' : ' ✗ wind') : ''}
                  {occupied.has(o.stand.id) ? ' · partner here' : ''}
                </option>
              ))}
              {placeStands
                .filter((x) => !advice.stands.some((o) => o.stand.id === x.id))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {STRUCTURE_ICON[standStructure(x)]} {x.name}
                  </option>
                ))}
            </select>
          <button className="btn small ghost" onClick={() => setLtab('log')}>
            End
          </button>
        </div>
      </div>

      {advice.alerts.map((a) => (
        <div key={a.id} className={`alert ${a.level}`}>
          {a.level === 'warn' ? '⚠️' : a.level === 'go' ? '🎯' : 'ℹ️'} {a.text}
        </div>
      ))}


      {ltab === 'now' && (
      <>
      <section className="card headline-card">
        <p className="headline">{advice.headline}</p>
        <p className="small now-tip">▸ <strong>{day.phase.name}:</strong> {day.phase.note}</p>
        {nowTips.slice(0, 2).map((t) => (
          <p key={t.text} className="small now-tip">
            ▸ {t.text}
          </p>
        ))}
      {w && (
        <div className="conditions-now">
          <span className="inline-wind">
            <WindArrow deg={w.windDirDeg} size={16} /> {compass(w.windDirDeg)} {Math.round(w.windMph)} mph
          </span>
          <span>{Math.round(w.tempF)}°F</span>
          <span>
            {hpaToInHg(w.pressureHpa).toFixed(2)} {w3 ? (w.pressureHpa - w3.pressureHpa > 0.7 ? '↑' : w.pressureHpa - w3.pressureHpa < -0.7 ? '↓' : '→') : ''}
          </span>
          <span>{day.moon.emoji}</span>
        </div>
      )}
      </section>

      <section className="card calling">
        <div className="calling-head">
          <h3>Calling: {advice.calling.technique}</h3>
          <span className={`call-timer ${callIn != null && callIn <= 0 ? 'due' : ''}`}>
            {advice.calling.quietReason ? 'Stay quiet' : callIn != null ? (callIn <= 0 ? 'Call now' : `Next in ${countdown(callIn)}`) : '—'}
          </span>
        </div>
        {advice.calling.quietReason && <p className="small warn-text">{advice.calling.quietReason}</p>}
        <p className="small muted">{advice.calling.seasonNote}</p>
        <details className="call-steps">
          <summary className="small">How to call now ({advice.calling.steps.length} steps, about every {advice.calling.intervalMin} min)</summary>
          <ol className="small">
            {advice.calling.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </details>
        <button className="btn block" onClick={() => log('called')}>
          🔊 I just called
        </button>
      </section>

      <section className="card compact-card">
        <h3>What's happening?</h3>
        <TallyCounters species={huntSpecies} tally={active.tally ?? {}} onChange={(tally) => save('hunts', { ...active, tally })} />
        <div className="quick-log">
          {quick.map((k) => (
            <button key={k} className={`btn ${k === 'harvest' ? 'primary' : ''}`} onClick={() => log(k)}>
              {k === 'buck_hung_up' && huntSpecies === 'turkey' ? 'Tom hung up' : k === 'buck_hung_up' ? 'Buck hung up' : EVENT_LABEL[k]}
            </button>
          ))}
          <button className={`btn ${shotPick ? 'active' : ''}`} onClick={() => setShotPick((v) => !v)}>
            🔫 Heard a shot
          </button>
        </div>
        {shotPick && (
          <div className="shot-pick">
            <span className="small">Which way did it come from? (helps me tell you where deer may move)</span>
            <div className="dir-grid">
              {COMPASS_8.map((d) => (
                <button
                  key={d}
                  className="btn small ghost"
                  onClick={async () => {
                    await log('shot', { dir: d as Compass8 });
                    setShotPick(false);
                  }}
                >
                  {d}
                </button>
              ))}
            </div>
            <button
              className="btn small"
              onClick={async () => {
                await log('shot');
                setShotPick(false);
              }}
            >
              Not sure / all around
            </button>
          </div>
        )}
      </section>

      </>
      )}

      {ltab === 'wind' && huntSpecies === 'deer' && <WindCoach day={day} wx={fc.wx} tz={fc.tz} place={fc.place} />}
      {ltab === 'wind' && huntSpecies === 'deer' && advice.stands.length > 1 && (
        <section className="card">
          <h3>Stands right now</h3>
          {advice.stands.slice(0, 4).map((o) => (
            <div key={o.stand.id} className="list-row">
              <div>
                <strong>
                  {o.stand.name} {o.stand.id === active.stand_id && <span className="pill">You're here</span>}
                </strong>
                <div className={`small ${o.ok ? 'muted' : 'warn-text'}`}>{o.why}</div>
              </div>
              {o.stand.id !== active.stand_id && (
                <button
                  className="btn small"
                  onClick={async () => {
                    await save('hunts', { ...active, stand_id: o.stand.id, events: [...active.events, { t: Date.now(), kind: 'moved', standId: o.stand.id }] });
                  }}
                >
                  Moved here
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {ltab === 'wind' && huntSpecies === 'turkey' && <TurkeySetupCard day={day} wx={fc.wx} place={fc.place} stand={stand} />}

      {ltab === 'tips' && (
      <>
      <AskCoach advice={advice} input={input} standName={stand?.name ?? null} targetName={targetDeer?.name ?? null} />

      <TipGroups tips={advice.tips} />
      </>
      )}

      {ltab === 'now' && advice.timeline.length > 0 && (
      <section className="card compact-card">
        <h3>Coming up</h3>
        {advice.timeline.slice(0, 3).map((t) => (
          <div key={`${t.label}${t.t}`} className="timeline-row small">
            <span>{formatTime(t.t, fc.tz)}</span>
            <span>{t.label}</span>
            <span className="muted">{t.t > now ? `in ${countdown(t.t - now)}` : 'now'}</span>
          </div>
        ))}
      </section>
      )}

      {ltab === 'log' && active.events.length > 0 && (
        <section className="card">
          <h3>Hunt log</h3>
          {[...active.events].reverse().map((e, i) => (
            <div key={i} className="timeline-row small">
              <span>{formatTime(e.t, fc.tz)}</span>
              <span>{EVENT_LABEL[e.kind]}</span>
              <span className="muted">{e.kind === 'moved' ? rows.stands.find((s) => s.id === e.standId)?.name : e.kind === 'shot' && e.dir ? `from the ${e.dir}` : ''}</span>
            </div>
          ))}
        </section>
      )}

      {ltab === 'log' && (
      <section className="card">
        <label className="toggle">
          <input
            type="checkbox"
            checked={keepOn}
            onChange={(e) => {
              setKeepOn(e.target.checked);
              saveLocal('coach:keepOn', e.target.checked);
            }}
          />{' '}
          Keep screen on
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={red}
            onChange={(e) => {
              setRed(e.target.checked);
              saveLocal('coach:red', e.target.checked);
            }}
          />{' '}
          Red low-light mode (easier on night vision, less glow)
        </label>
        <textarea className="input" rows={2} placeholder="Notes for this hunt (optional)" value={endNotes} onChange={(e) => setEndNotes(e.target.value)} />
        <HuntPhotoPicker
          paths={active.photos ?? []}
          onAdd={(ps) => {
            const cur = activeRef.current;
            if (cur) void save('hunts', { ...cur, photos: [...(cur.photos ?? []), ...ps] });
          }}
          onRemove={(p) => {
            const cur = activeRef.current;
            if (!cur || !confirm('Remove this picture?')) return;
            void save('hunts', { ...cur, photos: (cur.photos ?? []).filter((x) => x !== p) });
            void repo.deletePhoto(p).catch(() => {});
          }}
        />
        <label className="field">
          <span>Result</span>
          <select className="input" value={outcome} onChange={(e) => setOutcome(e.target.value as HuntOutcome)}>
            {(huntSpecies === 'turkey' ? (['none', 'tom', 'hen', 'missed'] as const) : (['none', 'buck', 'doe', 'missed'] as const)).map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABEL[o]}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn block danger-outline"
          onClick={async () => {
            const harvestedNow = ['buck', 'doe', 'tom', 'hen'].includes(outcome) && !active.events.some((e) => e.kind === 'harvest');
            await save('hunts', { ...active, ended_at: new Date().toISOString(), notes: endNotes, outcome: outcome !== 'none' ? outcome : active.events.some((e) => e.kind === 'harvest') ? (huntSpecies === 'turkey' ? 'tom' : 'buck') : 'none' });
            // Celebrate a harvest recorded at the end (one logged mid-hunt already celebrated).
            if (harvestedNow) celebrateHarvest({ species: huntSpecies });
          }}
        >
          ■ End hunt
        </button>
      </section>
      )}
    </div>
  );
}
