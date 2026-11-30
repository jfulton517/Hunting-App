import { useMemo } from 'react';
import { useData } from '../lib/data/store';
import type { DayForecast } from '../lib/forecast';
import { distanceM } from '../lib/geo';
import type { Place } from '../lib/location';
import { placeKey } from '../lib/placeWeather';
import { seasonOpen, stateLabel } from '../lib/regs';
import type { ForecastPrefs, Species } from '../lib/scoring';
import { formatDay, formatTime } from '../lib/time';
import { topSits } from '../lib/topSits';
import { useDeerAnalysis } from '../lib/useDeerAnalysis';
import { compass, type HourWeather } from '../lib/weather';
import { WeaponTipsCard } from './WeaponTipsCard';
import { RutCard } from './RutCard';
import { occupiedStands } from '../lib/sharing';
import { weaponLabel } from '../lib/weapons';
import { useRut } from '../lib/useRut';
import { useHuntSummary } from './HuntLog';
import { scoreColor, WindArrow } from './ui';

const WINDOW_NAME = { am: 'Morning', midday: 'Midday (all-day sit)', pm: 'Evening' } as const;

/** Rank the best upcoming sits at this place (shared by the Top sits view and the alert scheduler). */
export function useTopSits(species: Species, days: DayForecast[], wx: Map<number, HourWeather>, tz: string, place: Place, prefs: ForecastPrefs, limit = 3, horizon = 7) {
  const { rows, settings } = useData();
  const saved = rows.places.find((p) => placeKey(p) === placeKey(place));
  // Stands at this place: linked to it, unassigned, or within 5 km.
  const stands = useMemo(
    () =>
      rows.stands.filter((s) =>
        saved && s.place_id ? s.place_id === saved.id : s.lat != null && s.lon != null ? distanceM(s.lat, s.lon, place.lat, place.lon) < 5000 : !s.place_id,
      ),
    [rows.stands, saved, place.lat, place.lon],
  );
  const target = rows.deer.find((d) => d.is_target && d.status === 'active' && d.sex === 'buck') ?? null;
  const { pattern } = useDeerAnalysis(species === 'deer' ? target : null, place);
  const { summary } = useHuntSummary({ days, wx, tz, place });
  const standStats = useMemo(() => new Map((summary?.stands ?? []).map((x) => [x.standId, x])), [summary]);

  const result = useMemo(
    () =>
      topSits({
        species,
        days,
        wx,
        tz,
        stands,
        cameras: rows.cameras,
        sightings: rows.sightings,
        deer: rows.deer,
        hunts: rows.hunts.filter((h) => h.ended_at),
        settings,
        prefs,
        standStats,
        target: target && pattern && pattern.confidence !== 'none' ? { deer: target, pattern } : null,
        horizon,
        marks: rows.marks,
      }, limit),
    [species, days, wx, tz, stands, rows.cameras, rows.sightings, rows.deer, rows.hunts, rows.marks, settings, prefs, standStats, target, pattern, limit, horizon],
  );
  return { result, stands };
}

/** The 3 best upcoming sits for a mature buck (or a gobbler), with why and how to hunt each. */
export function TopSits({
  species,
  days,
  wx,
  tz,
  place,
  prefs,
  onOpenDay,
}: {
  species: Species;
  days: DayForecast[];
  wx: Map<number, HourWeather>;
  tz: string;
  place: Place;
  prefs: ForecastPrefs;
  onOpenDay: (key: string) => void;
}) {
  const { rows, settings, partnerHunts } = useData();
  const occupied = occupiedStands(partnerHunts);
  const { result, stands } = useTopSits(species, days, wx, tz, place, prefs);
  const today = days[0];
  const weapon = species === 'deer' ? settings.deerWeapon : settings.turkeyWeapon;
  const open = today ? seasonOpen(settings.stateCode, species, weapon, today.key, settings.customSeasons) : null;
  const goal = species === 'deer' ? `a ${settings.matureAge}+ year-old buck` : 'a gobbler';

  return (
    <section className="top-sits">
      <div className="section-head">
        <h2>Top sits this week</h2>
      </div>
      <p className="small muted">
        Ranked for the best chance at {goal} with your {weaponLabel(weapon).toLowerCase()}: the forecast, wind for each stand, stand rest, and {species === 'deer' ? 'where mature bucks have shown up on camera (daylight and recent visits count most)' : 'where turkeys show up on your cameras'}.
      </p>
      {open && <p className={`small ${open.open ? 'ok-text' : 'warn-text'}`}>{settings.stateCode ? `${stateLabel(settings.stateCode)}: ` : ''}{open.text}</p>}
      {!open && (
        <p className="small muted">
          {settings.stateCode ? `Add your ${stateLabel(settings.stateCode)} season dates` : 'Pick your state and add its season dates'} in Account → Season & property to skip closed days automatically.
        </p>
      )}

      {species === 'deer' && <RutTiming place={place} />}
      {result.sits.length === 0 && (!open || open.open || result.note !== open.text) && <div className="card">{result.note ?? 'No sits to rank yet.'}</div>}
      {result.sits.map((s, i) => {
        const day = days.find((d) => d.key === s.dayKey)!;
        return (
          <article key={`${s.dayKey}:${s.window}`} className="card sit">
            <div className="sit-head">
              <span className="sit-rank">#{i + 1}</span>
              <div className="grow">
                <strong>{s.stand ? s.stand.name : 'Your best setup for the wind'}</strong>
                {s.stand && occupied.has(s.stand.id) && s.dayKey === days[0]?.key && <span className="pill partner">🔴 Partner here now</span>}
                <div className="small muted">
                  <button className="link" onClick={() => onOpenDay(s.dayKey)}>
                    {formatDay(day.midnight + 12 * 3600e3, tz)}
                  </button>{' '}
                  · {WINDOW_NAME[s.window]} · best {formatTime(s.start, tz)}–{formatTime(s.end, tz)}
                </div>
              </div>
              <span className="sit-score" style={{ color: scoreColor(s.rating) }}>
                {(Math.max(10, s.rating) / 10).toFixed(1)}
              </span>
            </div>
            {s.windDeg != null && (
              <div className="small sit-wind">
                <WindArrow deg={s.windDeg} /> {compass(s.windDeg)} wind {s.windOk ? '✓' : '✗'}
              </div>
            )}
            <ul className="reasons small">
              {s.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            {s.cautions.length > 0 && (
              <ul className="cautions small">
                {s.cautions.map((r) => (
                  <li key={r}>⚠ {r}</li>
                ))}
              </ul>
            )}
            {s.plan.length > 0 && (
              <div className="sit-plan small">
                <strong>Plan</strong>
                <ul>
                  {s.plan.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        );
      })}
      {result.closedDays > 0 && result.sits.length > 0 && <p className="small muted">Skipped {result.closedDays} day{result.closedDays === 1 ? '' : 's'} when the season is closed for your {weaponLabel(weapon).toLowerCase()}.</p>}
      {stands.length === 0 && <p className="small muted">Add your stands and blinds (Account tab) and link cameras to them to rank exact stands.</p>}
      {species === 'deer' && rows.deer.every((d) => d.age_years == null && d.age_class === 'unknown') && (
        <p className="small muted">Tip: set each buck's age on the Bucks tab so the app knows which ones are mature.</p>
      )}
      {today && <WeaponTipsCard species={species} phaseKey={today.phase.key} phaseName={today.phase.name} />}
    </section>
  );
}

function RutTiming({ place }: { place: Place }) {
  const rut = useRut(place.lat, place.lon);
  return <RutCard info={rut.info} peak={rut.peak} manual={rut.manual} compact />;
}
