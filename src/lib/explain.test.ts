import { describe, expect, it } from 'vitest';
import { buildForecast } from './forecast';
import { explainDay } from './explain';
import { deerPhase } from './season';
import { DAY, HOUR, localMidnight } from './time';
import type { HourWeather } from './weather';

const TZ = 'America/Chicago';

function dayFor(date: number, lat: number, lon: number, opts: { tempF?: number } = {}) {
  const start = localMidnight(date, TZ) - 2 * DAY;
  const hours: HourWeather[] = [];
  for (let i = 0; i < 24 * 5; i++) {
    const t = start + i * HOUR;
    hours.push({ time: t, tempF: opts.tempF ?? 30, humidity: 70, pressureHpa: 1020, windMph: 5, gustMph: 9, windDirDeg: 315, precipIn: 0, precipProb: 5, snowIn: 0, cloudCover: 40, weatherCode: 2 });
  }
  const { days } = buildForecast({ lat, lon, species: 'deer', weather: { timezone: TZ, hours, fetchedAt: date }, normals: null, days: 2, now: date });
  return days.find((d) => d.hours.some((h) => h.legal)) ?? days[0];
}

describe('explainDay — teaching the why', () => {
  it('teaches late-season behavior and gives a verdict', () => {
    const date = Date.UTC(2026, 11, 26, 18); // Dec 26 at 36°N → late season
    expect(deerPhase(date, 36).key).toBe('late');
    const ex = explainDay(dayFor(date, 36, -86.6), 'deer');
    expect(ex.verdict).toMatch(/\/10/);
    expect(ex.lessons.length).toBeGreaterThan(0);
    expect(ex.lessons.some((l) => /food and cold|feed at night|afternoon/i.test(l.text))).toBe(true);
  });

  it('teaches the rut when in the seeking phase', () => {
    const date = Date.UTC(2026, 10, 18, 18); // mid-Nov at 36°N → seeking/peak
    const ex = explainDay(dayFor(date, 36, -86.6), 'deer');
    expect(ex.lessons.some((l) => /rut|does|all day/i.test(l.text))).toBe(true);
  });

  it('flags unseasonable warmth as the drag', () => {
    const date = Date.UTC(2026, 11, 26, 18);
    const ex = explainDay(dayFor(date, 36, -86.6, { tempF: 70 }), 'deer');
    expect(ex.lessons.some((l) => l.effect === 'bad')).toBe(true);
  });
});
