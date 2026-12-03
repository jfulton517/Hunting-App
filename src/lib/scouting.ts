// Scouting: log sign, food, cover, terrain and water where you find it, then get the best place
// to hunt on the property from what you've found. Deer and turkey each have their own list and
// their own scoring (whitetails live between bedding and food; turkeys between roost and strut).
import type { Compass8 } from './weather';
import type { Mark, MarkKind } from './data/types';
import { bearingDeg, destination, distanceM } from './geo';
import { compass8 } from './weather';
import { windsForFacing } from './wind';

export type Species = 'deer' | 'turkey';
export type ScoutGroup = 'sign' | 'food' | 'cover' | 'terrain' | 'water';

export const GROUP_LABEL: Record<ScoutGroup, string> = {
  sign: 'Sign',
  food: 'Food',
  cover: 'Timber & cover',
  terrain: 'Terrain',
  water: 'Water',
};

/** What to log, by species and group. */
export const SCOUT_KINDS: Record<Species, Record<ScoutGroup, MarkKind[]>> = {
  deer: {
    sign: ['rub', 'scrape', 'bed', 'trail', 'tracks', 'droppings', 'shed', 'deer_seen'],
    food: ['acorns_white', 'acorns_red', 'soft_mast', 'browse', 'ag_field', 'food_plot'],
    cover: ['thicket', 'cutover', 'pines', 'hardwoods', 'field_edge'],
    terrain: ['saddle', 'bench', 'ridge_point', 'crossing'],
    water: ['water'],
  },
  turkey: {
    sign: ['roost', 'gobble', 'strut', 'dust', 'scratching', 'turkey_tracks', 'turkey_droppings', 'feathers', 'turkey_seen'],
    food: ['green_field', 'ag_field', 'food_plot', 'acorns_white', 'soft_mast'],
    cover: ['hardwoods', 'pines', 'field_edge', 'nesting_cover', 'thicket'],
    terrain: ['ridge_point', 'bench', 'crossing'],
    water: ['water'],
  },
};

/** Quick details for some finds (stored in the mark's detail). */
export const DETAILS: Partial<Record<MarkKind, string[]>> = {
  rub: ['Big tree', 'Small tree', 'Rub line'],
  scrape: ['Fresh / active', 'Old', 'Licking branch'],
  tracks: ['Big', 'Small', 'Lots'],
  droppings: ['Fresh', 'Old'],
  bed: ['Single', 'Several'],
  acorns_white: ['Dropping now', 'Light crop', 'Heavy crop'],
  acorns_red: ['Dropping now', 'Light crop', 'Heavy crop'],
  turkey_droppings: ['J-shaped (gobbler)', 'Round (hen)'],
  turkey_tracks: ['Big (gobbler)', 'Small'],
  strut: ['Wing drag marks', 'Seen strutting'],
  water: ['Creek', 'Pond', 'Spring / seep'],
  trail: ['Heavy', 'Light'],
};

const DEER_W: Partial<Record<MarkKind, number>> = {
  scrape: 4, rub: 3, bed: 5, trail: 2, tracks: 1, droppings: 1, shed: 2, deer_seen: 3, crossing: 4,
  acorns_white: 4, acorns_red: 3, soft_mast: 3, browse: 2, ag_field: 3, food_plot: 3, food: 2,
  thicket: 3, cutover: 3, pines: 2, hardwoods: 1, field_edge: 2,
  saddle: 4, bench: 3, ridge_point: 2,
  water: 2,
};
const TURKEY_W: Partial<Record<MarkKind, number>> = {
  roost: 6, gobble: 3, strut: 5, dust: 4, scratching: 3, turkey_tracks: 1, turkey_droppings: 2, feathers: 1, turkey_seen: 3,
  green_field: 4, ag_field: 3, food_plot: 3, field_edge: 3, acorns_white: 2, soft_mast: 1,
  hardwoods: 2, pines: 2, nesting_cover: 2, thicket: 1,
  ridge_point: 1, bench: 1, crossing: 1,
  water: 1,
};
/** Extra weight for strong details. */
const DETAIL_BONUS: Record<string, number> = {
  'Big tree': 2, 'Rub line': 2, 'Fresh / active': 2, 'Licking branch': 1, Big: 1, Lots: 1, Fresh: 1, Several: 1,
  'Dropping now': 2, 'Heavy crop': 1, 'J-shaped (gobbler)': 1, 'Big (gobbler)': 1, 'Wing drag marks': 1, 'Seen strutting': 2, Heavy: 1,
};
/** Habitat doesn't go stale; sign does (scrapes and tracks fade in weeks). */
const LASTING: Set<MarkKind> = new Set(['thicket', 'cutover', 'pines', 'hardwoods', 'field_edge', 'nesting_cover', 'saddle', 'bench', 'ridge_point', 'crossing', 'water', 'ag_field', 'food_plot', 'green_field', 'browse', 'roost']);
const BEDDING: Set<MarkKind> = new Set(['bed', 'thicket', 'cutover', 'pines']);
const FOOD: Set<MarkKind> = new Set(['acorns_white', 'acorns_red', 'soft_mast', 'browse', 'ag_field', 'food_plot', 'food', 'green_field']);

export function scoutGroupOf(species: Species, kind: MarkKind): ScoutGroup | null {
  for (const g of Object.keys(SCOUT_KINDS[species]) as ScoutGroup[]) if (SCOUT_KINDS[species][g].includes(kind)) return g;
  return null;
}

/** How much one find counts now. */
export function markWeight(species: Species, m: Pick<Mark, 'kind' | 'detail' | 't'>, now = Date.now()): number {
  const base = (species === 'deer' ? DEER_W : TURKEY_W)[m.kind] ?? 0;
  if (!base) return 0;
  const bonus = m.detail ? DETAIL_BONUS[m.detail] ?? 0 : 0;
  const ageDays = Math.max(0, (now - Date.parse(m.t)) / 86400e3);
  const fade = LASTING.has(m.kind) ? 1 : Math.exp(-ageDays / (m.kind.startsWith('acorns') ? 45 : 30));
  return (base + bonus) * fade;
}

export interface ScoutPick {
  lat: number;
  lon: number;
  score: number;
  /** Plain-language reasons, strongest first */
  reasons: string[];
  /** Where to face (toward the sign / where animals come from) */
  facing: Compass8;
  /** Winds to hunt it on (your scent blows away from the animals) */
  winds: Compass8[];
  finds: Mark[];
  setup: string;
}

const LABEL: Partial<Record<MarkKind, string>> = {};
export const setScoutLabels = (labels: Partial<Record<MarkKind, string>>) => Object.assign(LABEL, labels);

/**
 * Best places to hunt from what you've found: every find is a candidate; each scores the finds
 * near it (closer counts more), with bonuses for whitetail travel between bedding and food and for
 * turkey setups between roost and strut zone. Returns up to `n` spots, best first, spread apart.
 */
export function recommend(species: Species, marks: Mark[], now = Date.now(), n = 3): ScoutPick[] {
  const finds = marks.filter((m) => !m.track_id && markWeight(species, m, now) > 0);
  if (!finds.length) return [];
  const radius = species === 'deer' ? 160 : 260;
  const candidates: ScoutPick[] = [];
  for (const c of finds) {
    const near = finds.map((m) => ({ m, d: distanceM(c.lat, c.lon, m.lat, m.lon) })).filter((x) => x.d <= radius);
    let score = 0;
    let wx = 0, wy = 0, wsum = 0;
    for (const { m, d } of near) {
      const w = markWeight(species, m, now) * (1 - (d / radius) * 0.6);
      score += w;
      wx += m.lon * w;
      wy += m.lat * w;
      wsum += w;
    }
    const kinds = new Set(near.map((x) => x.m.kind));
    const reasons: string[] = [];
    if (species === 'deer') {
      const bed = near.some((x) => BEDDING.has(x.m.kind));
      const food = near.some((x) => FOOD.has(x.m.kind));
      if (bed && food) {
        score *= 1.35;
        reasons.push('Between bedding cover and food: deer travel through here');
      }
      if (kinds.has('scrape') && kinds.has('rub')) reasons.push('Rubs and scrapes together: a buck is using this area');
      if (kinds.has('saddle') || kinds.has('crossing') || kinds.has('bench')) reasons.push('Terrain funnels movement here');
    } else {
      if (kinds.has('roost') && (kinds.has('strut') || kinds.has('green_field') || kinds.has('field_edge'))) {
        score *= 1.35;
        reasons.push('Close to a roost with a strut zone or field nearby');
      }
      if (kinds.has('strut') || kinds.has('dust')) reasons.push('Birds strut and dust here during the day');
    }
    // Diversity: several kinds of evidence beat one kind repeated.
    score *= 1 + Math.min(0.4, (kinds.size - 1) * 0.08);
    const lat = wsum ? wy / wsum : c.lat;
    const lon = wsum ? wx / wsum : c.lon;
    const top = [...near].sort((a, b) => markWeight(species, b.m, now) - markWeight(species, a.m, now));
    const counts = new Map<MarkKind, number>();
    for (const { m } of near) counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
    const list = [...counts.entries()]
      .sort((a, b) => (species === 'deer' ? DEER_W : TURKEY_W)[b[0]]! - (species === 'deer' ? DEER_W : TURKEY_W)[a[0]]!)
      .slice(0, 4)
      .map(([k, c2]) => `${c2 > 1 ? `${c2} ` : ''}${(LABEL[k] ?? k).toLowerCase()}${c2 > 1 && !(LABEL[k] ?? k).endsWith('s') ? 's' : ''}`);
    reasons.unshift(`Found here: ${list.join(', ')}`);

    // Face the animals: bedding/roost if known, else the strongest sign.
    const anchor =
      near.find((x) => (species === 'deer' ? BEDDING.has(x.m.kind) : x.m.kind === 'roost'))?.m ?? top[0].m;
    const away = distanceM(lat, lon, anchor.lat, anchor.lon) > 15;
    const facingDeg = away ? bearingDeg(lat, lon, anchor.lat, anchor.lon) : bearingDeg(lat, lon, top[Math.min(1, top.length - 1)].m.lat, top[Math.min(1, top.length - 1)].m.lon);
    const facing = compass8(facingDeg);
    let spot: [number, number] = [lat, lon];
    let setup: string;
    if (species === 'deer') {
      // Sit just off the sign, on the side your scent won't reach it: back off ~25 m away from it.
      spot = destination(lat, lon, (facingDeg + 180) % 360, 25);
      setup = 'Hang a stand or set a blind about 25 yards off the sign, facing it, so deer pass inside bow range without walking under you.';
    } else {
      const roost = near.find((x) => x.m.kind === 'roost')?.m;
      if (roost) {
        const toward = near.find((x) => x.m.kind === 'strut' || x.m.kind === 'green_field' || x.m.kind === 'field_edge')?.m;
        const deg = toward ? bearingDeg(roost.lat, roost.lon, toward.lat, toward.lon) : bearingDeg(roost.lat, roost.lon, lat, lon);
        spot = destination(roost.lat, roost.lon, deg, 130);
        setup = 'Set up about 140 yards from the roost on the way to where they strut and feed. Get in before first light without crossing under the roost.';
      } else {
        setup = 'Set up on the edge of this area with your back to a wide tree, decoys in the open where a gobbler can see them from a distance.';
      }
    }
    candidates.push({ lat: spot[0], lon: spot[1], score, reasons, facing, winds: windsForFacing(facing), finds: near.map((x) => x.m), setup });
  }
  // Best first, then spread the picks out (no two within the radius).
  candidates.sort((a, b) => b.score - a.score);
  const picks: ScoutPick[] = [];
  for (const c of candidates) {
    // Alternates must be worth hunting too, not one stray find.
    if (picks.length && c.score < picks[0].score * 0.3) break;
    if (picks.every((p) => distanceM(p.lat, p.lon, c.lat, c.lon) > radius)) picks.push(c);
    if (picks.length >= n) break;
  }
  return picks;
}

/** What to look for, by species. */
export const SCOUT_TIPS: Record<Species, string[]> = {
  deer: [
    'Look for rub lines and scrapes along field edges, ridges and old roads: big rubs on thick trees mean a mature buck.',
    'Find the bedding (thick cover, cutovers, pine thickets, points of ridges) and the food (acorns dropping now beat everything in the fall).',
    'The best stand is usually on a trail between bedding and food, at a pinch point, saddle or bench where deer have to pass.',
    'Mark water on dry, warm days: deer go to it before evening feeding.',
    'Scout fast and quiet, and stay out of the thickest bedding: you can bump deer off public land for weeks.',
  ],
  turkey: [
    'Roost birds the evening before: listen at dusk from ridges and log gobbles. The map triangulates the roost from two spots.',
    'Mature hardwoods or tall pines near water or a field are favorite roosts. Look for droppings and feathers under big trees.',
    'Find strut zones (open fields, logging roads, field edges): look for wing-drag marks in the dirt and J-shaped gobbler droppings.',
    'Dusting areas and scratchings in the leaves show where birds spend the middle of the day.',
    'Plan to set up between the roost and the strut zone, never past the roost where you have to walk under them.',
  ],
};
