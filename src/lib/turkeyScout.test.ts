import { describe, expect, it } from 'vitest';
import type { Mark } from './data/types';
import { destination, distanceM } from './geo';
import { nearestRoost, triangulate, turkeySetupFactor } from './turkeyScout';

const NOW = Date.UTC(2027, 3, 10, 12);
const mk = (id: string, kind: Mark['kind'], [lat, lon]: [number, number], bearing: number | null = null, daysAgo = 1): Mark => ({ id, place_id: null, track_id: null, kind, lat, lon, bearing, detail: null, note: '', t: new Date(NOW - daysAgo * 86400e3).toISOString() });

const roost: [number, number] = [35.94, -86.18];
const listenA = destination(roost[0], roost[1], 225, 400); // SW of the roost, hears it to the NE
const listenB = destination(roost[0], roost[1], 135, 350); // SE of the roost, hears it to the NW

describe('turkey scouting', () => {
  it('triangulates the roost from two gobble bearings', () => {
    const t = triangulate([mk('a', 'gobble', listenA, 45), mk('b', 'gobble', listenB, 315)]);
    expect(t).not.toBeNull();
    expect(distanceM(t!.lat, t!.lon, roost[0], roost[1])).toBeLessThan(15);
    // Parallel bearings don't cross
    expect(triangulate([mk('a', 'gobble', listenA, 45), mk('b', 'gobble', listenB, 45)])).toBeNull();
  });

  it('finds the nearest roost and rates fly-down setups', () => {
    const marks = [mk('r', 'roost', roost)];
    const setup = destination(roost[0], roost[1], 180, 160); // ~175 yd south
    const r = nearestRoost(marks, setup[0], setup[1], NOW)!;
    expect(r.yards).toBeGreaterThan(160);
    expect(Math.round(r.dirDeg)).toBe(0);
    const f = turkeySetupFactor({ lat: setup[0], lon: setup[1] }, marks, 'am', NOW);
    expect(f.mult).toBeGreaterThan(1.2);
    expect(f.reasons[0]).toMatch(/fly-down/);
    const tooClose = destination(roost[0], roost[1], 180, 40);
    expect(turkeySetupFactor({ lat: tooClose[0], lon: tooClose[1] }, marks, 'am', NOW).mult).toBeLessThan(1);
  });

  it('values strut zones later in the morning', () => {
    const spot = destination(roost[0], roost[1], 90, 900);
    const marks = [mk('s', 'strut', destination(spot[0], spot[1], 0, 60))];
    expect(turkeySetupFactor({ lat: spot[0], lon: spot[1] }, marks, 'midday', NOW).mult).toBeCloseTo(1.2, 2);
    expect(turkeySetupFactor({ lat: spot[0], lon: spot[1] }, [mk('s', 'strut', destination(spot[0], spot[1], 0, 60), null, 45)], 'midday', NOW).mult).toBe(1);
  });
});

describe('turkey camera activity', () => {
  it('counts visits by kind and part of day', async () => {
    const { turkeyCamStats } = await import('./turkeyScout');
    const s = (id: string, kind: 'tom' | 'jake' | 'hen', hUtc: number, cam = 'c1', min = 0) => ({ id, camera_id: cam, deer_id: null, taken_at: new Date(Date.UTC(2027, 3, 8, hUtc, min)).toISOString(), time_source: 'exif' as const, photo_path: null, kind, status: 'confirmed' as const, ai: null, weather: null, notes: '' });
    const stats = turkeyCamStats([s('a', 'tom', 12), s('a2', 'tom', 12, 'c1', 2), s('b', 'hen', 17), s('c', 'jake', 22), s('d', 'hen', 12, 'c2')], Date.UTC(2027, 3, 10), 30, -300);
    expect(stats[0].cameraId).toBe('c1');
    expect(stats[0]).toMatchObject({ toms: 1, jakes: 1, hens: 1, total: 3 });
    expect(stats[0].bins).toEqual({ morning: 1, midday: 1, evening: 1 });
  });
});

describe('turkey age', () => {
  it('estimates from spurs, then beard', async () => {
    const { estimateTurkeyAge, turkeyAgeLabel } = await import('./species');
    expect(estimateTurkeyAge(10, 1.25)).toBe(3);
    expect(estimateTurkeyAge(9, 0.75)).toBe(2);
    expect(estimateTurkeyAge(3, null)).toBe(1);
    expect(turkeyAgeLabel(3)).toBe('Longbeard');
  });
});
