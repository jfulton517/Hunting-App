// Season recap: what happened this season, from your hunt log, trail cams and shot tracks.
// Deer seasons run Aug–Feb ("2026–27"); spring turkey seasons Mar–Jun.
import type { Deer, Hunt, Mark, Sighting, Stand, Track } from './data/types';
import type { HuntResult } from './huntStats';
import { huntHours, seenCount } from './huntStats';
import { isMatureSighting } from './maturity';
import { summarizeTrack } from './tracking';
import { groupVisits } from './visits';

export interface SeasonKey {
  id: string; // "deer-2026" or "turkey-2027"
  species: 'deer' | 'turkey';
  label: string;
  start: number;
  end: number;
}

export function seasonOf(species: 'deer' | 'turkey', t: number): SeasonKey {
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  if (species === 'turkey') {
    // Spring season; fall birds count toward the next spring's recap.
    const yr = m >= 6 ? y + 1 : y;
    return { id: `turkey-${yr}`, species, label: `Spring ${yr} turkey`, start: Date.UTC(yr - 1, 6, 1), end: Date.UTC(yr, 6, 1) };
  }
  const yr = m >= 6 ? y : y - 1; // Jul–Jun
  return { id: `deer-${yr}`, species, label: `${yr}–${String(yr + 1).slice(2)} deer`, start: Date.UTC(yr, 6, 1), end: Date.UTC(yr + 1, 6, 1) };
}

/** Seasons that have hunts, newest first, always including the current one for `species`. */
export function seasonsWithData(hunts: Hunt[], species: 'deer' | 'turkey', now = Date.now()): SeasonKey[] {
  const map = new Map<string, SeasonKey>();
  const cur = seasonOf(species, now);
  map.set(cur.id, cur);
  for (const h of hunts.filter((x) => x.species === species)) {
    const k = seasonOf(h.species, Date.parse(h.started_at));
    map.set(k.id, k);
  }
  return [...map.values()].sort((a, b) => b.start - a.start);
}

export interface StandRecap {
  standId: string | null;
  name: string;
  sits: number;
  hours: number;
  seen: number;
  perHour: number;
  bucks: number;
  harvests: number;
}

export interface Recap {
  season: SeasonKey;
  sits: number;
  hours: number;
  seen: number;
  perHour: number;
  tally: { bucks: number; does: number; fawns: number; toms: number; hens: number };
  harvests: number;
  misses: number;
  stands: StandRecap[];
  timeOfDay: { label: string; sits: number; perHour: number }[];
  bestWeek: { start: number; sits: number; perHour: number } | null;
  forecast: { high: { sits: number; perHour: number }; low: { sits: number; perHour: number } } | null;
  cams: { photos: number; visits: number; matureDaylight: number; topBuck: { name: string; visits: number } | null };
  shots: { total: number; recovered: number; lost: number; avgTrailYards: number | null };
  partnerHelpers: number;
}

const per = (seen: number, hours: number) => (hours > 0 ? seen / hours : 0);

export function buildRecap(o: {
  season: SeasonKey;
  hunts: Hunt[];
  stands: Stand[];
  results?: HuntResult[];
  sightings: Sighting[];
  deer: Deer[];
  tracks: Track[];
  marks: Mark[];
  matureAge: number;
  tzOffsetMin?: number;
}): Recap {
  const { season } = o;
  const inSeason = (t: number) => t >= season.start && t < season.end;
  const hunts = o.hunts.filter((h) => h.species === season.species && h.ended_at && inSeason(Date.parse(h.started_at)));
  const hours = hunts.reduce((s, h) => s + huntHours(h), 0);
  const seen = hunts.reduce((s, h) => s + seenCount(h), 0);
  const tally = { bucks: 0, does: 0, fawns: 0, toms: 0, hens: 0 };
  for (const h of hunts) for (const k of Object.keys(tally) as (keyof typeof tally)[]) tally[k] += h.tally?.[k] ?? 0;
  const harvested = (h: Hunt) => h.outcome === 'buck' || h.outcome === 'doe' || h.outcome === 'tom' || h.outcome === 'hen' || h.events.some((e) => e.kind === 'harvest');
  const harvests = hunts.filter(harvested).length;
  const misses = hunts.filter((h) => h.outcome === 'missed').length;

  // By stand
  const byStand = new Map<string | null, Hunt[]>();
  for (const h of hunts) byStand.set(h.stand_id, [...(byStand.get(h.stand_id) ?? []), h]);
  const stands: StandRecap[] = [...byStand.entries()]
    .map(([id, list]) => {
      const hrs = list.reduce((s, h) => s + huntHours(h), 0);
      const sn = list.reduce((s, h) => s + seenCount(h), 0);
      return {
        standId: id,
        name: id ? o.stands.find((s) => s.id === id)?.name ?? 'Removed stand' : 'No stand',
        sits: list.length,
        hours: hrs,
        seen: sn,
        perHour: per(sn, hrs),
        bucks: list.reduce((s, h) => s + (h.tally?.bucks ?? h.events.filter((e) => e.kind === 'saw_buck' || e.kind === 'saw_target').length), 0),
        harvests: list.filter(harvested).length,
      };
    })
    .sort((a, b) => b.perHour - a.perHour || b.sits - a.sits);

  // Time of day (local hour of the start)
  const offset = (o.tzOffsetMin ?? 0) * 60e3;
  const tod = { Morning: [] as Hunt[], Midday: [] as Hunt[], Evening: [] as Hunt[] };
  for (const h of hunts) {
    const hr = new Date(Date.parse(h.started_at) + offset).getUTCHours();
    (hr < 10 ? tod.Morning : hr < 14 ? tod.Midday : tod.Evening).push(h);
  }
  const timeOfDay = (Object.entries(tod) as [string, Hunt[]][])
    .filter(([, l]) => l.length)
    .map(([label, l]) => ({ label, sits: l.length, perHour: per(l.reduce((s, h) => s + seenCount(h), 0), l.reduce((s, h) => s + huntHours(h), 0)) }));

  // Best week (at least 2 sits)
  const weeks = new Map<number, Hunt[]>();
  for (const h of hunts) {
    const t = Date.parse(h.started_at);
    const wk = Math.floor((t - season.start) / (7 * 86400e3));
    weeks.set(wk, [...(weeks.get(wk) ?? []), h]);
  }
  const bestWeek =
    [...weeks.entries()]
      .filter(([, l]) => l.length >= 2)
      .map(([wk, l]) => ({ start: season.start + wk * 7 * 86400e3, sits: l.length, perHour: per(l.reduce((s, h) => s + seenCount(h), 0), l.reduce((s, h) => s + huntHours(h), 0)) }))
      .sort((a, b) => b.perHour - a.perHour)[0] ?? null;

  // Forecast vs. results (Huntability 7+ vs. below)
  const scored = (o.results ?? []).filter((r) => r.forecast != null && hunts.some((h) => h.id === r.hunt.id));
  const band = (f: (x: number) => boolean) => {
    const l = scored.filter((r) => f(r.forecast!));
    return { sits: l.length, perHour: per(l.reduce((s, r) => s + r.seen, 0), l.reduce((s, r) => s + r.hours, 0)) };
  };
  const forecast = scored.length >= 2 ? { high: band((x) => x >= 70), low: band((x) => x < 70) } : null;

  // Trail cams
  const deerById = new Map(o.deer.map((d) => [d.id, d]));
  const photos = o.sightings.filter((s) => inSeason(Date.parse(s.taken_at)));
  const visits = groupVisits(photos);
  const mature = visits.filter((v) => isMatureSighting(v.lead, deerById, o.matureAge) && (!v.lead.weather || (v.lead.weather.minutesFromSunrise >= -30 && v.lead.weather.minutesFromSunset >= -30)));
  const byBuck = new Map<string, number>();
  for (const v of visits) if (v.lead.deer_id && deerById.get(v.lead.deer_id)?.sex === 'buck') byBuck.set(v.lead.deer_id, (byBuck.get(v.lead.deer_id) ?? 0) + 1);
  const top = [...byBuck.entries()].sort((a, b) => b[1] - a[1])[0];

  // Shots
  const tracks = o.tracks.filter((t) => t.species === season.species && inSeason(Date.parse(t.shot_at)));
  const trails = tracks.map((t) => summarizeTrack(t, o.marks).trailYards).filter((y) => y > 0);

  return {
    season,
    sits: hunts.length,
    hours,
    seen,
    perHour: per(seen, hours),
    tally,
    harvests,
    misses,
    stands,
    timeOfDay,
    bestWeek,
    forecast,
    cams: { photos: photos.length, visits: visits.length, matureDaylight: season.species === 'deer' ? mature.length : 0, topBuck: top ? { name: deerById.get(top[0])!.name, visits: top[1] } : null },
    shots: { total: tracks.length, recovered: tracks.filter((t) => t.status === 'recovered').length, lost: tracks.filter((t) => t.status === 'lost').length, avgTrailYards: trails.length ? Math.round(trails.reduce((a, b) => a + b, 0) / trails.length) : null },
    partnerHelpers: hunts.filter((h) => h.hunter && h.hunter.trim()).length,
  };
}

/** Plain-text summary to share. */
export function recapText(r: Recap): string {
  const lines = [`🦌 HuntCoach ${r.season.label} recap`];
  lines.push(`${r.sits} sits · ${Math.round(r.hours)} hours · ${r.seen} ${r.season.species === 'deer' ? 'deer' : 'turkeys'} seen (${r.perHour.toFixed(1)}/hr)`);
  lines.push(tallyText(r));
  if (r.harvests || r.misses) lines.push(`${r.harvests} harvest${r.harvests === 1 ? '' : 's'}${r.misses ? ` · ${r.misses} miss${r.misses === 1 ? '' : 'es'}` : ''}`);
  if (r.stands[0] && r.stands[0].sits >= 2) lines.push(`Best stand: ${r.stands[0].name} (${r.stands[0].perHour.toFixed(1)}/hr over ${r.stands[0].sits} sits)`);
  const tod = [...r.timeOfDay].sort((a, b) => b.perHour - a.perHour)[0];
  if (tod && r.timeOfDay.length > 1) lines.push(`Best time: ${tod.label.toLowerCase()} sits (${tod.perHour.toFixed(1)}/hr)`);
  if (r.cams.topBuck) lines.push(`Most-seen buck on camera: ${r.cams.topBuck.name} (${r.cams.topBuck.visits} visits)`);
  if (r.shots.total) lines.push(`Shots tracked: ${r.shots.total} (${r.shots.recovered} recovered)`);
  return lines.join('\n');
}

const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export function tallyText(r: Pick<Recap, 'season' | 'tally'>): string {
  return r.season.species === 'deer'
    ? `${pl(r.tally.bucks, 'buck', 'bucks')} · ${pl(r.tally.does, 'doe', 'does')} · ${pl(r.tally.fawns, 'fawn', 'fawns')}`
    : `${pl(r.tally.toms, 'tom', 'toms')} · ${pl(r.tally.hens, 'hen', 'hens')}`;
}
