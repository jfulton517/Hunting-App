import { describe, expect, it } from 'vitest';
import { compareDays, summarizePlaces, type PlaceForecast } from './compare';
import { buildForecast } from './forecast';
import { DAY, HOUR, localMidnight } from './time';
import type { HourWeather } from './weather';

const TZ = 'America/Chicago';
const NOW = Date.UTC(2026, 10, 29, 15);

function placeForecast(id: string, lat: number, lon: number, windFor: (day: number) => number, publicLand = false): PlaceForecast {
  const start = localMidnight(NOW, TZ) - 2 * DAY;
  const hours: HourWeather[] = Array.from({ length: 24 * 9 }, (_, i) => ({ time: start + i * HOUR, tempF: 36, humidity: 70, pressureHpa: 1018, windMph: windFor(Math.floor(i / 24) - 2), gustMph: windFor(Math.floor(i / 24) - 2) + 4, windDirDeg: 315, precipIn: 0, precipProb: 0, snowIn: 0, cloudCover: 40, weatherCode: 2 }));
  const { days } = buildForecast({ lat, lon, species: 'deer', weather: { timezone: TZ, hours, fetchedAt: NOW }, normals: null, days: 7, now: NOW, prefs: { firearmStart: '2026-11-21', firearmEnd: '2026-12-06', publicLand } });
  return { id, name: id, days };
}

describe('comparing hunting places', () => {
  it('picks the best place each day and summarizes', () => {
    // Farm is calm every day; the WMA is very windy early in the week.
    const farm = placeForecast('farm', 35.93, -86.18, () => 6);
    const wma = placeForecast('wma', 36.1, -86.4, (d) => (d < 3 ? 25 : 6));
    const days = compareDays([farm, wma], 7);
    expect(days).toHaveLength(7);
    expect(days[0].bestPlaceId).toBe('farm');
    expect(days[0].margin).toBeGreaterThan(10);
    const summary = summarizePlaces([farm, wma], days);
    expect(summary[0].id).toBe('farm');
  });

  it('treats near ties as no clear winner', () => {
    const a = placeForecast('a', 35.93, -86.18, () => 6);
    const b = placeForecast('b', 35.931, -86.181, () => 6);
    expect(compareDays([a, b], 3).every((d) => d.bestPlaceId === null)).toBe(true);
  });

  it('accounts for public-land pressure', () => {
    const priv = placeForecast('private', 35.93, -86.18, () => 6, false);
    const pub = placeForecast('public', 35.93, -86.18, () => 6, true);
    const days = compareDays([priv, pub], 7);
    expect(days.filter((d) => d.bestPlaceId === 'private').length).toBeGreaterThan(0);
    expect(days.some((d) => d.bestPlaceId === 'public')).toBe(false);
  });
});

describe('area harvest data in the comparison', () => {
  it('lets a much better area win when the weather is the same', () => {
    const a = { ...placeForecast('farm', 35.93, -86.18, () => 6), areaFactor: 1.12 };
    const b = { ...placeForecast('other', 35.931, -86.181, () => 6), areaFactor: 0.92 };
    const days = compareDays([a, b], 5);
    expect(days.every((d) => d.bestPlaceId === 'farm')).toBe(true);
    expect(days[0].cells[0].dayScore).toBe(days[0].cells[1].dayScore);
  });

  it('does not override a big weather difference', () => {
    const calm = { ...placeForecast('calm', 35.93, -86.18, () => 6), areaFactor: 0.9 };
    const windy = { ...placeForecast('windy', 35.93, -86.18, () => 28), areaFactor: 1.15 };
    expect(compareDays([calm, windy], 3)[0].bestPlaceId).toBe('calm');
  });
});
