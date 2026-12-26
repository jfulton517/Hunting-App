import type { Stand, StandStructure } from './data/types';
import { compass, compass8, COMPASS_8, type Compass8 } from './weather';

export type { Stand };

export const STRUCTURE_LABEL: Record<StandStructure, string> = {
  tree: 'Tree stand',
  saddle: 'Saddle',
  box: 'Box blind',
  ground: 'Ground / pop-up blind',
  open: 'Open sit',
};

export const STRUCTURE_ICON: Record<StandStructure, string> = {
  tree: '🪜',
  saddle: '🧗',
  box: '🏚',
  ground: '⛺',
  open: '🪑',
};

/** Whether the setup lifts your scent off the ground (tree, saddle, tower box blind). */
const ELEVATED: Record<StandStructure, boolean> = { tree: true, saddle: true, box: true, ground: false, open: false };
/** Whether walls contain your scent (box blind, pop-up/ground blind). */
const ENCLOSED: Record<StandStructure, boolean> = { tree: false, saddle: false, box: true, ground: true, open: false };

/** The structure of a stand, defaulting from the coarse `kind` for older saved stands. */
export function standStructure(s: Pick<Stand, 'kind' | 'structure'>): StandStructure {
  return s.structure ?? (s.kind === 'blind' ? 'ground' : 'tree');
}


/**
 * Good winds for a stand that faces `facing`: wind blowing from the direction you look
 * (or 45° either side) carries your scent behind you, away from where deer approach.
 */
export function windsForFacing(facing: Compass8): Compass8[] {
  const i = COMPASS_8.indexOf(facing);
  return [COMPASS_8[(i + 7) % 8], facing, COMPASS_8[(i + 1) % 8]];
}

export const FACING_NAME: Record<Compass8, string> = {
  N: 'North',
  NE: 'Northeast',
  E: 'East',
  SE: 'Southeast',
  S: 'South',
  SW: 'Southwest',
  W: 'West',
  NW: 'Northwest',
};

export function opposite(dir: Compass8): Compass8 {
  return COMPASS_8[(COMPASS_8.indexOf(dir) + 4) % 8];
}

/** Plain-language setup advice for a wind direction (degrees the wind blows FROM). */
export function windAdvice(deg: number): string {
  const from = compass(deg);
  const to = compass((deg + 180) % 360);
  return `Wind from the ${from} carries your scent ${to}. Set up ${to} (downwind) of where you expect deer, so they approach from the ${from} side. Walk in without crossing their travel routes upwind.`;
}

export function standsFor(stands: Stand[], deg: number | null): { good: Stand[]; bad: Stand[] } {
  if (deg == null) return { good: [], bad: stands };
  const dir = compass8(deg);
  return {
    good: stands.filter((s) => s.winds.includes(dir)),
    bad: stands.filter((s) => !s.winds.includes(dir)),
  };
}

/** The winds a stand can be hunted on — its saved list, or derived from its facing. */
export function effectiveWinds(s: Pick<Stand, 'winds' | 'facing'>): Compass8[] {
  return s.winds.length ? s.winds : s.facing ? windsForFacing(s.facing) : [];
}

/** Octants (0–4) between two 8-point directions, the short way around the compass. */
export function octantGap(a: Compass8, b: Compass8): number {
  const d = Math.abs(COMPASS_8.indexOf(a) - COMPASS_8.indexOf(b));
  return Math.min(d, 8 - d);
}

export type WindFit = 'good' | 'ok' | 'bad' | 'unknown';

/**
 * How well the current wind suits a setup — graded by how the structure handles scent:
 * - **Box blind** (enclosed + elevated): most forgiving. Never `bad`; a quartering wind is `good`.
 * - **Ground / pop-up blind** (enclosed, low): never `bad`, but off winds are only `ok` — scent sits
 *   at deer level, so it must be brushed in with the downwind windows shut.
 * - **Tree stand / saddle** (open, elevated): dead-on is `good`, a quartering wind is `ok` (height
 *   carries scent over deer), anything more is `bad`.
 * - **Open sit** (open, low): only a dead-on wind is `good`; anything off is `bad`.
 *
 * Returns `unknown` for calm/variable wind, or when the stand's facing isn't set.
 */
export function windFit(s: Pick<Stand, 'winds' | 'facing' | 'kind' | 'structure' | 'all_around'>, deg: number | null): WindFit {
  if (deg == null) return 'unknown';
  // A 360° setup (saddle, all-around blind): you set up to suit the wind, so it's never wrong.
  if (s.all_around) return 'good';
  const winds = effectiveWinds(s);
  if (!winds.length) return 'unknown';
  const gap = Math.min(...winds.map((w) => octantGap(w, compass8(deg))));
  if (gap === 0) return 'good';
  const st = standStructure(s);
  if (ENCLOSED[st]) return st === 'box' && gap === 1 ? 'good' : 'ok'; // walls contain scent
  if (ELEVATED[st]) return gap === 1 ? 'ok' : 'bad'; // tree / saddle: height tolerates quartering wind
  return 'bad'; // open sit: no cover, no height — anything off is wrong
}

/** One-line, structure-specific advice for the current wind fit (shared by the coaches). */
export function standWindAdvice(st: StandStructure, dir: Compass8, fit: WindFit, winds: Compass8[]): string {
  const best = winds.length ? ` Best on ${winds.join('/')} winds.` : '';
  if (fit === 'good') {
    return st === 'tree' || st === 'saddle'
      ? `${dir} wind is good here — up off the ground it carries your scent over deer.`
      : `${dir} wind is good here.`;
  }
  if (fit === 'ok') {
    if (st === 'box') return `${dir} wind: a box blind seals your scent in — shut the downwind windows and shoot from the crosswind side.`;
    if (st === 'ground') return `${dir} wind: a ground blind holds your scent, but brush it in and keep the downwind windows shut — your scent sits at deer level.`;
    return `${dir} wind quarters across — your height helps, but watch your downwind side as thermals shift.`;
  }
  // bad (only open sits and tree/saddle reach here)
  return st === 'open'
    ? `Wrong wind (${dir}): no cover and no height, so your scent goes straight to where deer approach.${best}`
    : `Wrong wind (${dir}): even up a tree your scent settles to where deer approach.${best}`;
}

/** Which way to look from a 360° setup: into the wind, so your scent blows behind you. */
export function suggestFacing(deg: number): Compass8 {
  return compass8(deg);
}

/** Advice for a setup you can shoot any direction from: which way to face for the current wind. */
export function allAroundAdvice(deg: number, deerDir?: Compass8 | null): string {
  const into = compass8(deg);
  const base = `Shoots any direction — set up facing ${into}, into the wind, so your scent blows behind you.`;
  if (!deerDir) return base;
  return octantGap(into, deerDir) <= 1
    ? `${base} That also looks toward where deer come from (${deerDir}).`
    : `${base} Deer usually come from ${deerDir}, so sit on that side only while the wind stays in your face.`;
}
