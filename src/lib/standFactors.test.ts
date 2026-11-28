import { describe, expect, it } from 'vitest';
import { coach, rankStands, type CoachInput } from './coach';
import type { Hunt, Sighting, Stand } from './data/types';
import { buildForecast } from './forecast';
import { accessAdvice, beddingFactor, foodFactor, restFactor, thermalFactor } from './standFactors';
import { DAY, HOUR, localMidnight } from './time';
import { cameraTrend } from './trends';
import type { HourWeather } from './weather';

const TZ = 'America/Chicago';
const NOW = Date.UTC(2026, 11, 10, 19); // Dec 10, 1 PM local (late season at 40°N)
const stand = (over: Partial<Stand> = {}): Stand => ({ id: 's', name: 'Stand', place_id: null, lat: null, lon: null, winds: [], facing: null, kind: 'stand', notes: '', ...over });
const hunt = (id: string, standId: string, daysAgo: number): Hunt => ({
  id,
  species: 'deer',
  stand_id: standId,
  target_deer_id: null,
  started_at: new Date(NOW - daysAgo * DAY - 3 * HOUR).toISOString(),
  ended_at: new Date(NOW - daysAgo * DAY).toISOString(),
  events: [],
  notes: '',
});

describe('stand factors', () => {
  it('asks you to rest a stand hunted repeatedly', () => {
    expect(restFactor(stand(), [hunt('a', 's', 0.5), hunt('b', 's', 2)], NOW)!.delta).toBeLessThan(-1);
    expect(restFactor(stand(), [hunt('a', 's', 5)], NOW)!.delta).toBe(0);
    expect(restFactor(stand(), [hunt('a', 'other', 0.5)], NOW)).toBeNull();
  });

  it('weights food by season, time of day and cold', () => {
    const lateEvening = foodFactor('food_plot', 'late', 'dusk', 20, 3)!;
    const lateMorning = foodFactor('food_plot', 'late', 'dawn', 20, 3)!;
    const earlyAcorns = foodFactor('acorns', 'early', 'dusk', 55, 0)!;
    const lateAcorns = foodFactor('acorns', 'late', 'dusk', 20, 0)!;
    expect(lateEvening.delta).toBeGreaterThan(1.5);
    expect(lateMorning.delta).toBeLessThan(lateEvening.delta);
    expect(lateMorning.text).toMatch(/risky in the morning/);
    expect(earlyAcorns.delta).toBeGreaterThan(lateAcorns.delta);
    expect(foodFactor('water', 'early', 'dusk', 80, 0)!.delta).toBeGreaterThan(0.5);
  });

  it('accounts for thermals by terrain', () => {
    const sr = NOW - 6 * HOUR;
    const ss = NOW + 3 * HOUR;
    expect(thermalFactor('bottom', NOW, sr, ss)!.bad).toBe(true); // midday rising out of bottoms
    expect(thermalFactor('ridge', NOW, sr, ss)!.delta).toBeGreaterThan(0);
    expect(thermalFactor('ridge', sr + 30 * 60_000, sr, ss)!.bad).toBe(true); // early-morning sinking air
    expect(thermalFactor('flat', NOW, sr, ss)).toBeNull();
  });

  it('keeps your scent out of the bedding area and warns about access', () => {
    expect(beddingFactor(stand({ bedding: 'SE' }), 315)!.delta).toBe(-2); // NW wind blows scent SE
    expect(beddingFactor(stand({ bedding: 'NW' }), 315)!.delta).toBeGreaterThan(0);
    expect(accessAdvice(stand({ access: 'N', bedding: 'N' }), 180)).toMatch(/same side as the bedding/);
  });

  it('spots rising camera activity', () => {
    const s = (id: string, daysAgo: number): Sighting => ({ id, camera_id: 'c', deer_id: null, taken_at: new Date(NOW - daysAgo * DAY).toISOString(), time_source: 'stamp', photo_path: null, kind: 'doe', status: 'confirmed', ai: null, weather: null, notes: '' });
    const rising = cameraTrend([s('1', 1), s('2', 2), s('3', 3), s('4', 4), s('5', 15)], 'c', NOW);
    expect(rising.trend).toBe('rising');
    const falling = cameraTrend([s('1', 9), s('2', 12), s('3', 15), s('4', 20), s('5', 25), s('6', 26)], 'c', NOW);
    expect(falling.trend).toBe('falling');
  });
});

describe('coach uses the new stand factors', () => {
  const start = localMidnight(NOW, TZ) - 2 * DAY;
  const hours: HourWeather[] = Array.from({ length: 24 * 5 }, (_, i) => ({ time: start + i * HOUR, tempF: 18, humidity: 70, pressureHpa: 1018, windMph: 7, gustMph: 10, windDirDeg: 315, precipIn: 0, precipProb: 0, snowIn: 0, snowDepthIn: 4, cloudCover: 40, weatherCode: 2 }));
  const { days } = buildForecast({ lat: 40.1, lon: -88.9, species: 'deer', weather: { timezone: TZ, hours, fetchedAt: NOW }, normals: null, days: 2, now: NOW });
  const base = (over: Partial<CoachInput>): CoachInput => ({ species: 'deer', now: NOW, startedAt: null, day: days[0], wx: new Map(hours.map((h) => [h.time, h])), stand: null, stands: [], cameras: [], target: null, events: [], tz: TZ, ...over });

  it('prefers a rested late-season food plot over a pressured stand that blows into bedding', () => {
    const evening = days[0].sun.sunset - 90 * 60_000;
    const plot = stand({ id: 'plot', name: 'Plot Stand', food: 'food_plot', facing: 'NW', winds: ['W', 'NW', 'N'] });
    const ridge = stand({ id: 'ridge', name: 'Ridge Stand', facing: 'NW', winds: ['W', 'NW', 'N'], bedding: 'SE' });
    const ranked = rankStands(base({ stands: [ridge, plot], hunts: [hunt('a', 'plot', 6), hunt('b', 'ridge', 0.3), hunt('c', 'ridge', 1)] }), evening);
    expect(ranked[0].stand.id).toBe('plot');
    expect(ranked[1].ok).toBe(false);
    expect(ranked[1].why).toMatch(/bedding area/);
    expect(ranked[1].why).toMatch(/Rest it/);
  });

  it('gives herd-based calling advice, snow tips and turkey roost setup', () => {
    const a = coach(base({ herd: { density: 'low', ratio: 'doe_heavy' }, pressureNote: 'Gun season pressure.' }));
    const text = a.tips.map((t) => t.text).join(' ');
    expect(text).toMatch(/Rattling works less/);
    expect(text).toMatch(/Low deer numbers/);
    expect(text).toMatch(/Snow on the ground/);
    expect(text).toMatch(/Gun season pressure/);
    const t = coach(base({ species: 'turkey', now: days[0].sun.sunrise - 2 * HOUR, roost: { dir: 'E', yards: 200 } }));
    expect(t.tips[0].text).toMatch(/roost to the E about 200 yards/);
  });
});
