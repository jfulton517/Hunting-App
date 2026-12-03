import { describe, expect, it } from 'vitest';
import type { Mark, MarkKind } from './data/types';
import { destination, distanceM } from './geo';
import { MARK_INFO } from './tracking';
import { markWeight, recommend, SCOUT_KINDS } from './scouting';

const NOW = Date.parse('2026-11-10T12:00:00Z');
const base = [36.0, -84.0] as const;
let n = 0;
const mk = (kind: MarkKind, deg: number, m: number, daysAgo = 1, detail: string | null = null): Mark => {
  const [lat, lon] = deg || m ? destination(base[0], base[1], deg, m) : base;
  return { id: `m${n++}`, place_id: 'p', track_id: null, kind, lat, lon, bearing: null, detail, note: '', t: new Date(NOW - daysAgo * 86400e3).toISOString() };
};

describe('scouting', () => {
  it('every scouting kind has a label and icon', () => {
    for (const sp of Object.values(SCOUT_KINDS)) for (const ks of Object.values(sp)) for (const k of ks) expect(MARK_INFO[k]?.label).toBeTruthy();
  });

  it('old sign fades, habitat does not', () => {
    const fresh = markWeight('deer', mk('scrape', 0, 0, 1), NOW);
    const old = markWeight('deer', mk('scrape', 0, 0, 60), NOW);
    expect(old).toBeLessThan(fresh / 5);
    expect(markWeight('deer', mk('thicket', 0, 0, 200), NOW)).toBe(markWeight('deer', mk('thicket', 0, 0, 1), NOW));
  });

  it('picks the cluster between bedding and food over a lone rub', () => {
    const marks = [
      mk('thicket', 0, 0), mk('bed', 10, 30), mk('rub', 90, 60, 2, 'Big tree'), mk('scrape', 90, 80, 1, 'Fresh / active'), mk('acorns_white', 90, 130, 3, 'Dropping now'),
      mk('rub', 270, 900), // far away, alone
    ];
    const picks = recommend('deer', marks, NOW);
    expect(picks.length).toBe(1); // the lone rub isn't worth listing
    expect(distanceM(picks[0].lat, picks[0].lon, base[0], base[1])).toBeLessThan(160);
    expect(picks[0].reasons.join(' ')).toMatch(/bedding cover and food/);
    expect(picks[0].winds).toContain(picks[0].facing);
  });

  it('turkey setup sits between the roost and the strut zone', () => {
    const marks = [mk('roost', 0, 0), mk('gobble', 0, 40), mk('strut', 90, 220, 2, 'Wing drag marks'), mk('green_field', 90, 240)];
    const [best] = recommend('turkey', marks, NOW);
    const fromRoost = distanceM(base[0], base[1], best.lat, best.lon);
    expect(fromRoost).toBeGreaterThan(100);
    expect(fromRoost).toBeLessThan(160);
    expect(best.lon).toBeGreaterThan(base[1]); // toward the strut zone (east)
  });

  it('ignores shot-recovery marks and other species', () => {
    expect(recommend('turkey', [mk('scrape', 0, 0)], NOW)).toEqual([]);
    expect(recommend('deer', [{ ...mk('scrape', 0, 0), track_id: 't' }], NOW)).toEqual([]);
  });
});
