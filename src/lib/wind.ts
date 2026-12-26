import type { Stand } from './data/types';
import { compass, compass8, COMPASS_8, type Compass8 } from './weather';

export type { Stand };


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
 * How well the current wind suits a stand or blind:
 * - `good`: the wind is one it's set up for — your scent blows behind you.
 * - `ok`: the wind quarters across (one octant off), or it's an enclosed blind,
 *   which contains your scent as long as you keep the downwind windows shut.
 * - `bad`: the wind carries your scent toward where deer approach.
 * - `unknown`: calm/variable wind, or the stand's facing isn't set yet.
 *
 * Blinds are far more wind-forgiving than open stands, so they are never `bad`
 * on wind alone — the UI reminds the hunter to manage the windows.
 */
export function windFit(s: Pick<Stand, 'winds' | 'facing' | 'kind'>, deg: number | null): WindFit {
  if (deg == null) return 'unknown';
  const winds = effectiveWinds(s);
  if (!winds.length) return 'unknown';
  const dir = compass8(deg);
  const gap = Math.min(...winds.map((w) => octantGap(w, dir)));
  if (gap === 0) return 'good';
  if (gap === 1) return 'ok';
  return s.kind === 'blind' ? 'ok' : 'bad';
}
