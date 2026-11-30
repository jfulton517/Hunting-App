import { describe, expect, it } from 'vitest';
import type { Deer, Hunt, Sighting, Stand, Track } from './data/types';
import { buildRecap, recapText, seasonOf, seasonsWithData } from './recap';

const H = 3600e3;
const hunt = (id: string, stand: string | null, start: number, hrs: number, tally: Hunt['tally'], outcome: Hunt['outcome'] = 'none'): Hunt => ({
  id, species: 'deer', stand_id: stand, target_deer_id: null, started_at: new Date(start).toISOString(), ended_at: new Date(start + hrs * H).toISOString(), events: [], notes: '', hunter: '', tally, outcome,
});
const stands: Stand[] = [
  { id: 'f', name: 'Field Blind', place_id: null, lat: null, lon: null, winds: [], kind: 'blind', notes: '' },
  { id: 't', name: 'Tree Stand', place_id: null, lat: null, lon: null, winds: [], kind: 'stand', notes: '' },
];
// Central time: 12 UTC = 6 AM, 21 UTC = 3 PM
const d = (m: number, day: number, h: number) => Date.UTC(2026, m, day, h);

describe('season recap', () => {
  it('picks the right season', () => {
    expect(seasonOf('deer', d(10, 20, 12)).id).toBe('deer-2026');
    expect(seasonOf('deer', Date.UTC(2027, 0, 10)).id).toBe('deer-2026');
    expect(seasonOf('deer', d(10, 20, 12)).label).toBe('2026–27 deer');
    expect(seasonOf('turkey', Date.UTC(2027, 3, 10)).id).toBe('turkey-2027');
    expect(seasonsWithData([], 'deer', d(10, 20, 12))[0].id).toBe('deer-2026');
  });

  it('adds up sits, sightings, stands, time of day, cams and shots', () => {
    const hunts = [
      hunt('1', 'f', d(10, 2, 21), 3, { bucks: 2, does: 4 }),
      hunt('2', 'f', d(10, 4, 21), 3, { bucks: 1, does: 5 }, 'buck'),
      hunt('3', 't', d(10, 3, 12), 4, { does: 2 }),
      hunt('4', 't', d(10, 5, 12), 4, { fawns: 1 }, 'missed'),
      hunt('old', 'f', Date.UTC(2025, 10, 10, 21), 3, { bucks: 9 }), // last season
    ];
    const deer: Deer[] = [{ id: 'b', name: '4x4', sex: 'buck', description: '', points: 8, age_class: 'mid-age', age_years: 3.5, is_target: true, status: 'active', reference_sighting_id: null }];
    const s = (id: string, t: number): Sighting => ({ id, camera_id: 'c', deer_id: 'b', taken_at: new Date(t).toISOString(), time_source: 'exif', photo_path: null, kind: 'buck', status: 'confirmed', ai: null, weather: null, notes: '' });
    const sightings = [s('a', d(9, 20, 22)), s('a2', d(9, 20, 22) + 60e3), s('c', d(10, 1, 22))];
    const tracks: Track[] = [{ id: 'tr', place_id: null, name: 'Shot', species: 'deer', weapon: 'compound', shot_at: new Date(d(10, 4, 23)).toISOString(), evidence: 'lung', status: 'recovered', note: '' }];
    const r = buildRecap({ season: seasonOf('deer', d(10, 20, 12)), hunts, stands, sightings, deer, tracks, marks: [], matureAge: 3.5, tzOffsetMin: -360 });
    expect(r.sits).toBe(4);
    expect(r.hours).toBe(14);
    expect(r.seen).toBe(15);
    expect(r.tally.bucks).toBe(3);
    expect(r.harvests).toBe(1);
    expect(r.misses).toBe(1);
    expect(r.stands[0].name).toBe('Field Blind');
    expect(r.stands[0].perHour).toBeCloseTo(2, 5);
    expect(r.timeOfDay.map((x) => x.label).sort()).toEqual(['Evening', 'Morning']);
    expect(r.cams.visits).toBe(2); // burst counts once
    expect(r.cams.topBuck).toEqual({ name: '4x4', visits: 2 });
    expect(r.shots).toMatchObject({ total: 1, recovered: 1 });
    const text = recapText(r);
    expect(text).toMatch(/4 sits · 14 hours · 15 deer seen/);
    expect(text).toMatch(/Best stand: Field Blind/);
    expect(text).toMatch(/Best time: evening/);
  });
});
