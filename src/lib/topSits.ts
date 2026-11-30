// Rank the best upcoming sits (day × morning/midday/evening × stand) for the best chance at a
// mature buck (or a spring gobbler): forecast Huntability for those hours, how well each stand
// suits the wind and rest, and where mature bucks have actually shown up on camera, in daylight
// and recently. Pure functions so it's testable and works offline.
import { rankStands, type CoachInput, type StandOption } from './coach';
import type { Camera, Deer, Hunt, Mark, Sighting, Stand, UserSettings } from './data/types';
import { turkeySetupFactor } from './turkeyScout';
import { isTurkeyKind } from './species';
import type { DayForecast } from './forecast';
import { distanceM } from './geo';
import { isMatureSighting } from './maturity';
import type { DeerPattern, TimeBin } from './patterns';
import { seasonOpen } from './regs';
import { huntingPressure, type ForecastPrefs, type Species } from './scoring';
import { sitPlan } from './bowTips';
import { DAY, HOUR, MINUTE } from './time';
import { groupVisits } from './visits';
import { compass, type HourWeather } from './weather';

export type SitWindow = 'am' | 'midday' | 'pm';

export interface SitEvidence {
  /** Mature-buck (or turkey) visits at this stand's cameras, weighted by recency */
  score: number;
  visits: number;
  daylight: number;
  /** Visits in the same part of the day as this sit */
  sameTime: number;
  lastSeen: number | null;
  bucks: string[];
}

export interface TopSit {
  dayKey: string;
  window: SitWindow;
  start: number;
  end: number;
  /** 0–100 (shown as 1–10) */
  rating: number;
  /** Forecast Huntability for the best 2 hours */
  base: number;
  stand: Stand | null;
  windDeg: number | null;
  windOk: boolean;
  evidence: SitEvidence | null;
  reasons: string[];
  cautions: string[];
  plan: string[];
  season: string | null;
}

export interface TopSitsInput {
  species: Species;
  days: DayForecast[];
  wx: Map<number, HourWeather>;
  tz: string;
  stands: Stand[];
  cameras: Camera[];
  sightings: Sighting[];
  deer: Deer[];
  hunts: Hunt[];
  settings: UserSettings;
  prefs: ForecastPrefs;
  standStats?: CoachInput['standStats'];
  target?: { deer: Deer; pattern: DeerPattern } | null;
  now?: number;
  /** How many days ahead to consider */
  horizon?: number;
  /** Map marks (turkey roosts, gobbles, strut zones) */
  marks?: Mark[];
}

const BIN: Record<SitWindow, TimeBin> = { am: 'dawn', midday: 'midday', pm: 'dusk' };
const RUT = ['seeking', 'peak', 'secondrut'];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function binOf(t: number, day: DayForecast): TimeBin {
  const sr = day.sun.sunrise;
  const ss = day.sun.sunset;
  if (t >= sr - HOUR && t <= sr + 2 * HOUR) return 'dawn';
  if (t >= ss - 45 * MINUTE - 2 * HOUR && t <= ss + 2.5 * HOUR) return 'dusk';
  if (t > sr + 2 * HOUR && t < ss - 2.75 * HOUR) return 'midday';
  return 'night';
}

/** Cameras that watch a stand: linked to it, or within 400 m. */
export function standCameras(stand: Stand, cameras: Camera[]): Camera[] {
  return cameras.filter(
    (c) => c.stand_id === stand.id || (c.lat != null && c.lon != null && stand.lat != null && stand.lon != null && distanceM(stand.lat, stand.lon, c.lat, c.lon) <= 400),
  );
}

/**
 * Where mature bucks (or turkeys) have shown up, per stand, from trail-cam photos in the last
 * 45 days. Bursts of photos count once; daylight and recent visits count more.
 */
export function standEvidence(
  stand: Stand,
  input: Pick<TopSitsInput, 'species' | 'cameras' | 'sightings' | 'deer' | 'settings'>,
  dayOf: (t: number) => DayForecast | null,
  now: number,
): Map<TimeBin | 'all', SitEvidence> {
  const camIds = new Set(standCameras(stand, input.cameras).map((c) => c.id));
  const out = new Map<TimeBin | 'all', SitEvidence>();
  if (!camIds.size) return out;
  const deerById = new Map(input.deer.map((d) => [d.id, d]));
  const relevant = input.sightings.filter((s) => {
    if (!s.camera_id || !camIds.has(s.camera_id)) return false;
    const t = Date.parse(s.taken_at);
    if (now - t > 45 * DAY || t > now) return false;
    if (input.species === 'turkey') return isTurkeyKind(s.kind);
    const d = s.deer_id ? deerById.get(s.deer_id) : null;
    return isMatureSighting(s, deerById, input.settings.matureAge) || (!!d && d.is_target && d.status === 'active');
  });
  const all: SitEvidence = { score: 0, visits: 0, daylight: 0, sameTime: 0, lastSeen: null, bucks: [] };
  for (const v of groupVisits(relevant)) {
    const t = Date.parse(v.lead.taken_at);
    const day = dayOf(t);
    const bin = v.lead.weather ? fromConditions(v.lead.weather) : day ? binOf(t, day) : 'night';
    const daylight = bin !== 'night';
    // Recency half-life of two weeks; a daylight visit is worth three night visits.
    const w = Math.pow(0.5, (now - t) / (14 * DAY)) * (daylight ? 1 : 1 / 3);
    for (const key of ['all', bin] as const) {
      let e = out.get(key);
      if (!e) out.set(key, (e = { score: 0, visits: 0, daylight: 0, sameTime: 0, lastSeen: null, bucks: [] }));
      e.score += w;
      e.visits++;
      if (daylight) e.daylight++;
      e.lastSeen = Math.max(e.lastSeen ?? 0, t);
      const name = v.lead.deer_id ? deerById.get(v.lead.deer_id)?.name : null;
      if (name && !e.bucks.includes(name)) e.bucks.push(name);
    }
  }
  if (!out.has('all')) out.set('all', all);
  return out;
}

function fromConditions(c: { minutesFromSunrise: number; minutesFromSunset: number }): TimeBin {
  if (c.minutesFromSunrise >= -60 && c.minutesFromSunrise <= 120) return 'dawn';
  if (c.minutesFromSunset >= -45 && c.minutesFromSunset <= 150) return 'dusk';
  if (c.minutesFromSunrise > 120 && c.minutesFromSunset > 150) return 'midday';
  return 'night';
}

/** The best 2 consecutive legal hours inside [from, to). */
function bestHours(day: DayForecast, from: number, to: number): { start: number; end: number; score: number } | null {
  const hours = day.hours.filter((h) => h.legal && h.t + HOUR > from && h.t < to);
  let best: { start: number; end: number; score: number } | null = null;
  for (let i = 0; i < hours.length; i++) {
    const a = hours[i];
    const b = hours[i + 1] && hours[i + 1].t - a.t === HOUR ? hours[i + 1] : null;
    const score = b ? (a.score + b.score) / 2 : a.score * 0.97;
    if (!best || score > best.score) best = { start: a.t, end: (b ?? a).t + HOUR, score };
  }
  return best;
}

function windowsFor(day: DayForecast, species: Species): { window: SitWindow; from: number; to: number }[] {
  const [l0, l1] = day.legal;
  const sr = day.sun.sunrise;
  const ss = day.sun.sunset;
  const out: { window: SitWindow; from: number; to: number }[] = [{ window: 'am', from: l0, to: sr + 3 * HOUR }];
  const allDay = species === 'deer' ? RUT.includes(day.phase.key) || day.phase.middayBoost >= 0.1 : ['peakgobble', 'nesting'].includes(day.phase.key);
  if (allDay) out.push({ window: 'midday', from: sr + 3 * HOUR, to: species === 'deer' ? ss - 3 * HOUR : ss - 4 * HOUR });
  if (species === 'deer') out.push({ window: 'pm', from: ss - 3.5 * HOUR, to: l1 });
  else out.push({ window: 'pm', from: ss - 3 * HOUR, to: l1 });
  return out.filter((w) => w.to > w.from);
}

const fmtAgo = (now: number, t: number) => {
  const d = Math.floor((now - t) / DAY);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

/** Rank upcoming sits. Returns the best `limit` sits, at most one per day and time of day. */
export function topSits(input: TopSitsInput, limit = 3): { sits: TopSit[]; closedDays: number; note: string | null } {
  const now = input.now ?? Date.now();
  const horizon = input.horizon ?? 7;
  const { species, settings } = input;
  const weapon = species === 'deer' ? settings.deerWeapon : settings.turkeyWeapon;
  const days = input.days.filter((d) => !d.estimated && d.midnight + DAY > now).slice(0, horizon);
  const dayOf = (t: number) => input.days.find((d) => t >= d.midnight && t < d.midnight + DAY) ?? null;
  const evidence = new Map(input.stands.map((s) => [s.id, standEvidence(s, input, dayOf, now)]));
  let closedDays = 0;
  let note: string | null = null;
  const candidates: TopSit[] = [];

  for (const day of days) {
    const open = seasonOpen(settings.stateCode, species, weapon, day.key, settings.customSeasons);
    if (open && !open.open) {
      closedDays++;
      note ??= open.text;
      continue;
    }
    const pressure = huntingPressure(day.midnight + 12 * HOUR, { ...input.prefs, tz: input.tz });
    const gunSeason = species === 'deer' && pressure.label != null;
    for (const w of windowsFor(day, species)) {
      const hours = bestHours(day, Math.max(w.from, now), w.to);
      if (!hours) continue;
      const mid = hours.start + HOUR;
      const coachInput: CoachInput = {
        species,
        now: mid,
        startedAt: null,
        day,
        wx: input.wx,
        stand: null,
        stands: input.stands,
        cameras: input.cameras,
        target: input.target ?? null,
        events: [],
        tz: input.tz,
        standStats: input.standStats,
        hunts: input.hunts,
        sightings: input.sightings,
      };
      const wxh = input.wx.get(Math.floor(mid / HOUR) * HOUR);
      const windDeg = wxh && wxh.windMph >= 2 ? wxh.windDirDeg : null;
      const options: (StandOption | null)[] = input.stands.length ? rankStands(coachInput, mid) : [null];
      for (const opt of options) {
        const stand = opt?.stand ?? null;
        const ev = stand ? evidence.get(stand.id) : undefined;
        const evAll = ev?.get('all') ?? null;
        const evSame = ev?.get(BIN[w.window]) ?? null;
        const reasons: string[] = [];
        const cautions: string[] = [];
        let mult = 1;
        if (opt) {
          // Bow hunters can't get away with a bad wind; it nearly rules a stand out.
          if (!opt.windOk) {
            mult *= 0.55;
            cautions.push(`Wrong wind for ${stand!.name}.`);
          }
          if (!opt.targetSafe) {
            mult *= 0.75;
            cautions.push('Your scent would drift toward where your target buck travels.');
          }
          // Stand factors (rest, food, thermals, bedding, camera trend, your log): score 4 = neutral.
          mult *= 1 + clamp((opt.score - 4) / 16, -0.2, 0.2);
        }
        if (evAll && evAll.visits) {
          const e = evAll.score + 1.5 * (evSame?.score ?? 0);
          mult *= 1 + 0.3 * (1 - Math.exp(-e / 2.5));
        }
        if (species === 'deer' && w.window === 'midday' && stand?.kind === 'stand') mult *= 1.03;
        if (species === 'turkey' && stand && input.marks?.length) {
          const tf = turkeySetupFactor(stand, input.marks, w.window, now);
          mult *= tf.mult;
          reasons.push(...tf.reasons);
        }
        // Soft cap above 60 so strong sits still rank against each other instead of all hitting 10.
        const raw = hours.score * mult;
        const rating = Math.round(clamp(raw <= 60 ? raw : 60 + 40 * (1 - Math.exp(-(raw - 60) / 40)), 0, 100));

        reasons.push(`Forecast Huntability ${(Math.max(10, hours.score) / 10).toFixed(1)} for these hours`);
        if (opt?.windOk && windDeg != null) reasons.push(`${compass(windDeg)} wind works for ${stand!.name}`);
        if (evAll && evAll.visits) {
          const who = evAll.bucks.length ? evAll.bucks.slice(0, 2).join(' and ') : species === 'deer' ? `${settings.matureAge}+ year-old bucks` : 'turkeys';
          const sameTxt = evSame && evSame.visits ? `, ${evSame.visits} at this time of day` : '';
          reasons.push(
            `${who} on this stand's camera${standCameras(stand!, input.cameras).length > 1 ? 's' : ''}: ${evAll.visits} visit${evAll.visits === 1 ? '' : 's'} in 45 days (${evAll.daylight} in daylight${sameTxt}), last ${fmtAgo(now, evAll.lastSeen!)}`,
          );
        }
        if (opt) {
          const stat = input.standStats?.get(opt.stand.id);
          if (stat && stat.ratio > 1.1) reasons.push(`Your hunts here: ${stat.perHour.toFixed(1)} deer seen an hour`);
          reasons.push(...opt.factors.filter((x) => !x.bad && x.delta > 0).map((x) => x.text.replace(/\.$/, '')).slice(0, 2));
          cautions.push(...opt.factors.filter((x) => x.bad || x.delta < 0).map((x) => x.text).slice(0, 2));
        }
        const temp = day.tempAnomaly;
        if (species === 'deer' && temp != null && temp <= -6) reasons.push(`${Math.round(-temp)}° colder than normal, which gets mature bucks on their feet`);
        if (species === 'deer' && RUT.includes(day.phase.key)) reasons.push(`${day.phase.name}: bucks are cruising in daylight`);
        if (gunSeason && pressure.label) cautions.push(pressure.label);

        candidates.push({
          dayKey: day.key,
          window: w.window,
          start: hours.start,
          end: hours.end,
          rating,
          base: Math.round(hours.score),
          stand,
          windDeg,
          windOk: opt?.windOk ?? true,
          evidence: evAll,
          reasons,
          cautions: [...new Set(cautions)],
          plan: sitPlan({
            species,
            weapon,
            methods: species === 'deer' ? settings.deerMethods : settings.turkeyMethods,
            phaseKey: day.phase.key,
            window: w.window,
            standKind: stand?.kind ?? null,
            downwind: windDeg != null ? compass((windDeg + 180) % 360) : null,
            gunSeason,
            maxShotYards: settings.maxShotYards,
          }),
          season: open?.segment?.name ?? null,
        });
      }
    }
  }

  candidates.sort((a, b) => b.rating - a.rating || a.start - b.start);
  const used = new Set<string>();
  const sits: TopSit[] = [];
  for (const c of candidates) {
    const key = `${c.dayKey}:${c.window}`;
    if (used.has(key)) continue;
    used.add(key);
    sits.push(c);
    if (sits.length >= limit) break;
  }
  if (!sits.length && !note) note = 'No forecast hours left in the next week. Pull to refresh the forecast.';
  return { sits, closedDays, note: sits.length ? null : note };
}
