// Compare what the forecast said with what hunters actually saw, so the app can show how
// well it predicts movement on this property and lean toward stands that produce.
import type { Hunt, HuntTally } from './data/types';
import { buildForecast } from './forecast';
import { HOUR } from './time';
import type { WeatherForecast } from './weather';

export interface HuntResult {
  hunt: Hunt;
  hours: number;
  seen: number;
  perHour: number;
  /** Average Huntability (0–100) over the hours hunted, from the weather that actually happened */
  forecast: number | null;
}

const DEER_KEYS: (keyof HuntTally)[] = ['bucks', 'does', 'fawns'];
const TURKEY_KEYS: (keyof HuntTally)[] = ['toms', 'hens'];

/** Animals seen: the tally if filled in, otherwise the quick-log taps. */
export function seenCount(h: Hunt): number {
  const keys = h.species === 'turkey' ? TURKEY_KEYS : DEER_KEYS;
  const fromTally = keys.reduce((n, k) => n + (h.tally?.[k] ?? 0), 0);
  if (fromTally > 0 || (h.tally && keys.some((k) => h.tally![k] != null))) return fromTally;
  const kinds = h.species === 'turkey' ? ['saw_turkey'] : ['saw_buck', 'saw_doe', 'saw_target'];
  return h.events.filter((e) => kinds.includes(e.kind)).length;
}

export function huntHours(h: Hunt): number {
  if (!h.ended_at) return 0;
  return Math.max(0, (Date.parse(h.ended_at) - Date.parse(h.started_at)) / HOUR);
}

/** Average hourly Huntability over the hunt, scored with the weather that actually happened. */
export function forecastForHunt(h: Hunt, weather: WeatherForecast, lat: number, lon: number, rutPeak: string | null): number | null {
  if (!h.ended_at) return null;
  const start = Date.parse(h.started_at);
  const end = Date.parse(h.ended_at);
  const { days } = buildForecast({ lat, lon, species: h.species, weather, normals: null, days: 2, now: start, rutPeak });
  const scores = days
    .flatMap((d) => d.hours)
    .filter((x) => x.t + HOUR > start && x.t < end && !x.estimated)
    .map((x) => x.score);
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
}

export interface Band {
  label: string;
  hunts: number;
  hours: number;
  seen: number;
  perHour: number | null;
}

export interface StandStat {
  standId: string;
  hunts: number;
  hours: number;
  seen: number;
  perHour: number;
  /** Multiplier vs. the property average, pulled toward 1 when there are few hunts */
  ratio: number;
}

export interface HuntSummary {
  results: HuntResult[];
  bands: Band[];
  stands: StandStat[];
  propertyPerHour: number | null;
  insights: string[];
}

const BANDS: [string, number, number][] = [
  ['Huntability under 5', 0, 50],
  ['Huntability 5–7', 50, 70],
  ['Huntability 7+', 70, 101],
];

export function summarizeHunts(results: HuntResult[]): HuntSummary {
  const done = results.filter((r) => r.hours > 0);
  const totalHours = done.reduce((s, r) => s + r.hours, 0);
  const totalSeen = done.reduce((s, r) => s + r.seen, 0);
  const propertyPerHour = totalHours > 0 ? totalSeen / totalHours : null;

  const bands: Band[] = BANDS.map(([label, lo, hi]) => {
    const rs = done.filter((r) => r.forecast != null && r.forecast >= lo && r.forecast < hi);
    const hours = rs.reduce((s, r) => s + r.hours, 0);
    const seen = rs.reduce((s, r) => s + r.seen, 0);
    return { label, hunts: rs.length, hours, seen, perHour: hours > 0 ? seen / hours : null };
  });

  const byStand = new Map<string, HuntResult[]>();
  for (const r of done) {
    if (!r.hunt.stand_id) continue;
    if (!byStand.has(r.hunt.stand_id)) byStand.set(r.hunt.stand_id, []);
    byStand.get(r.hunt.stand_id)!.push(r);
  }
  const stands: StandStat[] = [...byStand.entries()].map(([standId, rs]) => {
    const hours = rs.reduce((s, r) => s + r.hours, 0);
    const seen = rs.reduce((s, r) => s + r.seen, 0);
    const perHour = hours > 0 ? seen / hours : 0;
    const raw = propertyPerHour && propertyPerHour > 0 ? (perHour + 0.1) / (propertyPerHour + 0.1) : 1;
    const weight = rs.length / (rs.length + 3); // a couple of hunts shouldn't swing it much
    return { standId, hunts: rs.length, hours, seen, perHour, ratio: 1 + (Math.min(2.5, Math.max(0.4, raw)) - 1) * weight };
  });
  stands.sort((a, b) => b.perHour - a.perHour);

  const insights: string[] = [];
  const low = bands[0];
  const high = bands[2];
  if (done.length < 3) insights.push('Log a few more hunts (yours and other hunters\') to see how well the forecast predicts movement on this property.');
  else if (low.perHour != null && high.perHour != null && low.hunts >= 2 && high.hunts >= 2) {
    if (high.perHour > low.perHour * 1.3)
      insights.push(`The forecast is working here: hunts rated 7+ averaged ${high.perHour.toFixed(1)} deer an hour, vs ${low.perHour.toFixed(1)} on hunts rated under 5.`);
    else
      insights.push(`So far, high-rated hunts (${high.perHour.toFixed(1)}/hr) haven't beaten low-rated ones (${low.perHour.toFixed(1)}/hr). Food, pressure, or stand location may matter more here than weather. Keep logging.`);
  } else insights.push('Keep logging hunts across good and poor forecast days, so the app can compare them.');
  return { results, bands, stands, propertyPerHour, insights };
}
