import { describe, expect, it } from 'vitest';
import { daylightBuckAlerts, nightBeforeAlerts } from './alerts';
import type { Deer, Sighting } from './data/types';
import type { DayForecast } from './forecast';
import { DAY, HOUR } from './time';
import type { TopSit } from './topSits';

const TZ = 'America/Chicago';
const MID = Date.UTC(2026, 10, 30, 6); // Nov 30 local midnight (Central)
const day = (i: number) => ({ key: `2026-11-${30 + i}`.replace('2026-11-31', '2026-12-01').replace('2026-11-32', '2026-12-02').replace('2026-11-33', '2026-12-03'), midnight: MID + i * DAY }) as DayForecast;
const days = [0, 1, 2, 3].map(day);
const sit = (dayKey: string, rating: number, name: string): TopSit =>
  ({ dayKey, window: 'pm', start: MID + 15 * HOUR, end: MID + 17 * HOUR, rating, base: rating, stand: { id: name, name } as never, windDeg: 315, windOk: true, evidence: { daylight: 2 } as never, reasons: [], cautions: [], plan: [], season: null }) as TopSit;

describe('push alerts', () => {
  it('schedules one night-before alert per evening about the best sit the next day', () => {
    const sits = [sit(days[1].key, 62, 'Tree Stand'), sit(days[1].key, 78, 'Ground Blind - Field'), sit(days[2].key, 55, 'Tree Stand')];
    const a = nightBeforeAlerts(sits, days, TZ, '19:30', MID + 8 * HOUR);
    expect(a).toHaveLength(2);
    expect(a[0].title).toMatch(/Ground Blind - Field \(7\.8\/10\)/);
    expect(a[0].body).toMatch(/NW wind ✓/);
    expect(new Date(a[0].send_at).getTime()).toBe(MID + 19.5 * HOUR);
    // After tonight's alert time, tonight is skipped.
    expect(nightBeforeAlerts(sits, days, TZ, '19:30', MID + 20 * HOUR)[0].dedupe_key).toBe(`night:${days[1].key}`);
  });

  it('alerts once per daylight visit by a mature buck', () => {
    const buck: Deer = { id: 'b', name: '4x4', sex: 'buck', description: '', points: 8, age_class: 'mid-age', age_years: 3.5, is_target: true, status: 'active', reference_sighting_id: null };
    const now = MID + 20 * HOUR;
    const s = (id: string, t: number): Sighting => ({ id, camera_id: 'water', deer_id: 'b', taken_at: new Date(t).toISOString(), time_source: 'exif', photo_path: null, kind: 'buck', status: 'confirmed', ai: null, weather: null, notes: '' });
    const sightings = [s('1', MID + 16 * HOUR), s('2', MID + 16 * HOUR + 60_000), s('3', MID + 2 * HOUR)];
    const a = daylightBuckAlerts({ sightings, deer: [buck], cameras: [{ id: 'water', name: 'Water Through', place_id: null, stand_id: 'f', lat: null, lon: null, notes: '' }], stands: [{ id: 'f', name: 'Ground Blind - Field' } as never], matureAge: 3.5, isDaylight: (t) => t > MID + 12 * HOUR && t < MID + 17 * HOUR, now });
    expect(a).toHaveLength(1);
    expect(a[0].title).toBe('4x4 ★ in daylight on Water Through');
    expect(a[0].body).toMatch(/Ground Blind - Field/);
    expect(a[0].dedupe_key).toBe('buck:1');
  });
});
