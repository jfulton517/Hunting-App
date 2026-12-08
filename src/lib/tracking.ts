// Shot recovery: how long to wait before tracking, what the marks so far say (shot distance,
// direction run, how far the blood trail goes), and where to search next.
import type { HitEvidence, Mark, MarkKind, Track } from './data/types';
import { bearingDeg, distanceM } from './geo';
import { HOUR, MINUTE } from './time';
import { compass } from './weather';

export const MARK_INFO: Record<MarkKind, { label: string; icon: string; track: boolean }> = {
  shooter: { label: 'Where I shot from', icon: '👤', track: true },
  hit: { label: 'Where the animal stood', icon: '🎯', track: true },
  arrow: { label: 'Arrow / bolt found', icon: '🏹', track: true },
  blood: { label: 'Blood', icon: '🩸', track: true },
  last_blood: { label: 'Last blood', icon: '🔻', track: true },
  recovered: { label: 'Recovered', icon: '✅', track: true },
  scrape: { label: 'Scrape', icon: '🪨', track: false },
  rub: { label: 'Rub', icon: '🪵', track: false },
  bed: { label: 'Bedding', icon: '🛏️', track: false },
  food: { label: 'Food source', icon: '🌽', track: false },
  trail: { label: 'Trail', icon: '🛤️', track: false },
  crossing: { label: 'Crossing / funnel', icon: '🔀', track: false },
  water: { label: 'Water', icon: '💧', track: false },
  parking: { label: 'Parking / access', icon: '🅿️', track: false },
  roost: { label: 'Turkey roost', icon: '🪹', track: false },
  gobble: { label: 'Gobble heard (from here)', icon: '📣', track: false },
  strut: { label: 'Strut zone', icon: '🪭', track: false },
  dust: { label: 'Dusting / feeding area', icon: '💨', track: false },
  // Scouting finds
  tracks: { label: 'Tracks', icon: '🐾', track: false },
  droppings: { label: 'Droppings', icon: '💩', track: false },
  shed: { label: 'Shed antler', icon: '🦌', track: false },
  deer_seen: { label: 'Deer seen', icon: '👀', track: false },
  scratching: { label: 'Scratchings', icon: '🍂', track: false },
  turkey_tracks: { label: 'Turkey tracks', icon: '👣', track: false },
  turkey_droppings: { label: 'Turkey droppings', icon: '🟤', track: false },
  feathers: { label: 'Feathers', icon: '🪶', track: false },
  turkey_seen: { label: 'Turkeys seen', icon: '🦃', track: false },
  acorns_white: { label: 'White oak acorns', icon: '🌰', track: false },
  acorns_red: { label: 'Red oak acorns', icon: '🌰', track: false },
  soft_mast: { label: 'Soft mast (persimmon, apple…)', icon: '🍎', track: false },
  browse: { label: 'Browse / greenbrier', icon: '🌿', track: false },
  ag_field: { label: 'Crop field', icon: '🌾', track: false },
  food_plot: { label: 'Food plot', icon: '🌱', track: false },
  green_field: { label: 'Green field / clover', icon: '🍀', track: false },
  thicket: { label: 'Thick cover', icon: '🌲', track: false },
  cutover: { label: 'Cutover / clearcut', icon: '🪓', track: false },
  pines: { label: 'Pines', icon: '🌲', track: false },
  hardwoods: { label: 'Mature hardwoods', icon: '🌳', track: false },
  field_edge: { label: 'Field edge', icon: '🏞️', track: false },
  nesting_cover: { label: 'Nesting cover', icon: '🌾', track: false },
  saddle: { label: 'Saddle', icon: '⛰️', track: false },
  bench: { label: 'Bench', icon: '🪑', track: false },
  ridge_point: { label: 'Ridge point', icon: '🔺', track: false },
  landowner: { label: 'Landowner', icon: '🏠', track: false },
  other: { label: 'Other', icon: '📍', track: false },
};

export const KEY_SPOTS: MarkKind[] = ['scrape', 'rub', 'bed', 'food', 'trail', 'crossing', 'water', 'parking', 'other'];
export const TURKEY_SPOTS: MarkKind[] = ['roost', 'gobble', 'strut', 'dust'];

/** Which map layer a mark belongs to, so the hunter can pick what shows. 'track' = shot-recovery marks. */
export type MarkCategory = 'deer' | 'turkey' | 'habitat' | 'landowner' | 'track';
export const MARK_CATEGORY: Record<MarkKind, MarkCategory> = {
  shooter: 'track',
  hit: 'track',
  arrow: 'track',
  blood: 'track',
  last_blood: 'track',
  recovered: 'track',
  scrape: 'deer',
  rub: 'deer',
  bed: 'deer',
  trail: 'deer',
  crossing: 'deer',
  tracks: 'deer',
  droppings: 'deer',
  shed: 'deer',
  deer_seen: 'deer',
  scratching: 'deer',
  roost: 'turkey',
  gobble: 'turkey',
  strut: 'turkey',
  dust: 'turkey',
  turkey_tracks: 'turkey',
  turkey_droppings: 'turkey',
  feathers: 'turkey',
  turkey_seen: 'turkey',
  food: 'habitat',
  water: 'habitat',
  parking: 'habitat',
  acorns_white: 'habitat',
  acorns_red: 'habitat',
  soft_mast: 'habitat',
  browse: 'habitat',
  ag_field: 'habitat',
  food_plot: 'habitat',
  green_field: 'habitat',
  thicket: 'habitat',
  cutover: 'habitat',
  pines: 'habitat',
  hardwoods: 'habitat',
  field_edge: 'habitat',
  nesting_cover: 'habitat',
  saddle: 'habitat',
  bench: 'habitat',
  ridge_point: 'habitat',
  other: 'habitat',
  landowner: 'landowner',
};

export const EVIDENCE: Record<HitEvidence, { label: string; sign: string; waitMin: number; advice: string }> = {
  heart: { label: 'Heart', sign: 'Bright red blood, often heavy spray; animal bolts hard, low to the ground', waitMin: 30, advice: 'Most heart-shot deer go under 100 yards. Wait 30 minutes, then track quietly.' },
  lung: { label: 'Lungs', sign: 'Bright pink, frothy blood with bubbles on the arrow', waitMin: 45, advice: 'Double-lung deer rarely go far. Wait 30–60 minutes and follow the blood.' },
  liver: { label: 'Liver', sign: 'Dark maroon blood, no bubbles; deer often walks off hunched', waitMin: 4 * 60, advice: 'Back out quietly and wait 3–4 hours (overnight if it is evening and the weather is cool). Pushing a liver-hit deer loses it.' },
  gut: { label: 'Gut / paunch', sign: 'Green or brown matter, foul smell, thin or little blood', waitMin: 10 * 60, advice: 'Back out and wait 8–12 hours. A gut-hit deer beds close if it is left alone. Come back with a buddy and plan to grid-search near bedding and water.' },
  muscle: { label: 'Muscle / leg / high back', sign: 'Bright red blood with no bubbles that thins out quickly; deer runs normally', waitMin: 60, advice: 'Usually survivable. Wait an hour, follow carefully, and if blood peters out within a few hundred yards, look for the deer on your cameras in the coming days.' },
  unknown: { label: 'Not sure', sign: 'Arrow not found or hard to read', waitMin: 2 * 60, advice: 'When in doubt, wait longer: at least 2 hours. Mark the spot, back out quietly, and check the hit site carefully when you return.' },
};

export interface TrackSummary {
  shooter: Mark | null;
  hit: Mark | null;
  shotYards: number | null;
  ranDeg: number | null;
  ranText: string | null;
  trail: Mark[];
  last: Mark | null;
  trailYards: number;
  /** Straight-line yards from the hit to the last mark found */
  fromHitYards: number | null;
  /** Bearing from the hit to the last blood (which way the trail actually heads) */
  headingDeg: number | null;
  recovered: Mark | null;
  /** When it's OK to start tracking */
  trackAt: number;
  waitLeftMin: number;
}

const YD = 1.09361;
const yards = (m: number) => Math.round(m * YD);

/** Everything the marks so far say about a track. */
export function summarizeTrack(track: Track, marks: Mark[], now = Date.now()): TrackSummary {
  const mine = marks.filter((m) => m.track_id === track.id).sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const shooter = mine.find((m) => m.kind === 'shooter') ?? null;
  const hit = mine.find((m) => m.kind === 'hit') ?? null;
  const trail = mine.filter((m) => ['hit', 'arrow', 'blood', 'last_blood', 'recovered'].includes(m.kind));
  let trailM = 0;
  for (let i = 1; i < trail.length; i++) trailM += distanceM(trail[i - 1].lat, trail[i - 1].lon, trail[i].lat, trail[i].lon);
  const last = [...trail].reverse().find((m) => m.kind !== 'hit') ?? null;
  const ranDeg = hit?.bearing ?? null;
  const wait = EVIDENCE[track.evidence ?? 'unknown'].waitMin;
  const trackAt = Date.parse(track.shot_at) + wait * MINUTE;
  return {
    shooter,
    hit,
    shotYards: shooter && hit ? yards(distanceM(shooter.lat, shooter.lon, hit.lat, hit.lon)) : null,
    ranDeg,
    ranText: ranDeg != null ? compass(ranDeg) : null,
    trail,
    last,
    trailYards: yards(trailM),
    fromHitYards: hit && last ? yards(distanceM(hit.lat, hit.lon, last.lat, last.lon)) : null,
    headingDeg: hit && last && distanceM(hit.lat, hit.lon, last.lat, last.lon) > 5 ? bearingDeg(hit.lat, hit.lon, last.lat, last.lon) : ranDeg,
    recovered: mine.find((m) => m.kind === 'recovered') ?? null,
    trackAt,
    waitLeftMin: Math.max(0, Math.ceil((trackAt - now) / MINUTE)),
  };
}

/** What to do next, step by step, given the marks so far. */
export function nextSteps(track: Track, s: TrackSummary, now = Date.now()): string[] {
  if (s.recovered) return ['Recovered. Tag him before moving him, take photos, and mark the spot for your records.'];
  const out: string[] = [];
  if (!s.shooter) out.push('Mark where you shot from (use GPS while you are still there).');
  if (!s.hit) out.push('Mark where the animal was standing when you shot. Look for hair, blood or a scuffed spot.');
  if (s.hit && s.ranDeg == null) out.push('Set the direction it ran: tap the map the way it went, or pick a direction.');
  if (s.waitLeftMin > 0) {
    out.push(`Wait before tracking: start at ${new Date(s.trackAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} (${s.waitLeftMin >= 60 ? `${Math.floor(s.waitLeftMin / 60)} h ${s.waitLeftMin % 60} min` : `${s.waitLeftMin} min`} left). ${EVIDENCE[track.evidence ?? 'unknown'].advice}`);
    return out;
  }
  if (!s.last) out.push(`Start at the hit site${s.ranText ? ` and work ${s.ranText}` : ''}. Mark the first blood you find.`);
  else {
    out.push(`Keep marking blood as you go${s.headingDeg != null ? `; the trail is heading ${compass(s.headingDeg)}` : ''}. One person stays on the last blood while another looks ahead.`);
    if (s.last.kind === 'last_blood') {
      out.push('Lost the trail? Mark it as last blood, then circle out from it in widening loops (25, 50, 100 yards).');
      out.push('Wounded deer head downhill, toward water, and into the thickest cover nearby. Check those first, and look under brush and in creek bottoms.');
    }
  }
  if (now - Date.parse(track.shot_at) > 3 * HOUR) out.push('If it gets dark or you run out of sign, back out and return at first light, or call a tracking dog (many states allow leashed dogs).');
  return out;
}

export function newTrackName(now = new Date()): string {
  return `Shot ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
