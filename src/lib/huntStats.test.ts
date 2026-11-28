import { describe, expect, it } from 'vitest';
import type { Hunt } from './data/types';
import { forecastForHunt, huntHours, seenCount, summarizeHunts, type HuntResult } from './huntStats';
import { DAY, HOUR, localMidnight } from './time';
import type { HourWeather } from './weather';

const TZ = 'America/Chicago';
const base = (over: Partial<Hunt> = {}): Hunt => ({
  id: 'h',
  species: 'deer',
  stand_id: 'tree',
  target_deer_id: null,
  started_at: '2026-11-20T12:00:00Z',
  ended_at: '2026-11-20T15:00:00Z',
  events: [],
  notes: '',
  ...over,
});
const result = (forecast: number, seen: number, stand = 'tree', hours = 3): HuntResult => ({ hunt: base({ stand_id: stand }), hours, seen, perHour: seen / hours, forecast });

describe('hunt results', () => {
  it('counts animals from the tally, else from quick-log taps', () => {
    expect(seenCount(base({ tally: { bucks: 2, does: 5, fawns: 1 } }))).toBe(8);
    expect(seenCount(base({ tally: { bucks: 0, does: 0 } }))).toBe(0);
    expect(seenCount(base({ events: [{ t: 1, kind: 'saw_doe' }, { t: 2, kind: 'saw_buck' }, { t: 3, kind: 'called' }] }))).toBe(2);
    expect(seenCount(base({ species: 'turkey', tally: { toms: 1, hens: 4, bucks: 9 } }))).toBe(5);
    expect(huntHours(base())).toBe(3);
  });

  it('compares deer per hour by forecast band and says whether the forecast is working', () => {
    const s = summarizeHunts([result(80, 9), result(75, 6), result(40, 1), result(30, 2), result(60, 3)]);
    expect(s.bands[2]).toMatchObject({ hunts: 2, perHour: 2.5 });
    expect(s.bands[0]).toMatchObject({ hunts: 2, perHour: 0.5 });
    expect(s.insights[0]).toMatch(/forecast is working/);
  });

  it('learns a stand bonus but stays modest with few hunts', () => {
    const s = summarizeHunts([result(60, 9, 'creek'), result(60, 9, 'creek'), result(60, 9, 'creek'), result(60, 1, 'ridge'), result(60, 1, 'ridge'), result(60, 1, 'ridge')]);
    const creek = s.stands.find((x) => x.standId === 'creek')!;
    const ridge = s.stands.find((x) => x.standId === 'ridge')!;
    expect(creek.ratio).toBeGreaterThan(1.2);
    expect(ridge.ratio).toBeLessThan(0.8);
    const one = summarizeHunts([result(60, 9, 'creek'), result(60, 1, 'ridge')]);
    expect(one.stands.find((x) => x.standId === 'creek')!.ratio).toBeLessThan(creek.ratio);
  });

  it('scores a past hunt from the weather that actually happened', () => {
    const day = Date.UTC(2026, 10, 20, 18);
    const start = localMidnight(day, TZ) - DAY;
    const hours: HourWeather[] = Array.from({ length: 72 }, (_, i) => ({ time: start + i * HOUR, tempF: 35, humidity: 70, pressureHpa: 1018, windMph: 6, gustMph: 10, windDirDeg: 315, precipIn: 0, precipProb: 0, snowIn: 0, cloudCover: 40, weatherCode: 2 }));
    const dawn = forecastForHunt(base({ started_at: '2026-11-20T12:30:00Z', ended_at: '2026-11-20T14:30:00Z' }), { timezone: TZ, hours, fetchedAt: day }, 40.1, -88.9, null)!;
    const midday = forecastForHunt(base({ started_at: '2026-11-20T17:00:00Z', ended_at: '2026-11-20T19:00:00Z' }), { timezone: TZ, hours, fetchedAt: day }, 40.1, -88.9, null)!;
    expect(dawn).toBeGreaterThan(midday);
  });
});
