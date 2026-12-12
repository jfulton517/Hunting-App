import { describe, expect, it } from 'vitest';
import { buildForecast } from './forecast';
import { huntingPressure } from './scoring';
import { turkeyPhase } from './season';
import { DAY, HOUR, localMidnight, localParts } from './time';
import type { HourWeather } from './weather';
import type { Sighting, SightingConditions } from './data/types';

const TZ = 'America/Chicago';
const NOW = Date.UTC(2026, 11, 3, 15); // Dec 3 2026
const LAT = 40.1;
const LON = -88.9;

function wx(tweak?: (h: HourWeather, localHour: number, dayIndex: number) => void): HourWeather[] {
  const start = localMidnight(NOW, TZ) - 2 * DAY;
  return Array.from({ length: 24 * 6 }, (_, i) => {
    const h: HourWeather = { time: start + i * HOUR, tempF: 30, humidity: 70, pressureHpa: 1018, windMph: 7, gustMph: 11, windDirDeg: 315, precipIn: 0, precipProb: 0, snowIn: 0, cloudCover: 40, weatherCode: 2 };
    tweak?.(h, localParts(h.time, TZ).hour, Math.floor(i / 24) - 2);
    return h;
  });
}
const build = (hours: HourWeather[], extra: Partial<Parameters<typeof buildForecast>[0]> = {}) =>
  buildForecast({ lat: LAT, lon: LON, species: 'deer', weather: { timezone: TZ, hours, fetchedAt: NOW }, normals: null, days: 3, now: NOW, ...extra });
const hourAt = (days: ReturnType<typeof build>['days'], d: number, h: number) => days[d].hours.find((x) => localParts(x.t, TZ).hour === h)!;

describe('new prediction factors', () => {
  it('uses the legal shooting minutes from settings', () => {
    const { days } = build(wx(), { prefs: { legal: { deer: [45, 15], turkey: [30, 0] } } });
    expect(days[1].legal[0]).toBe(days[1].sun.sunrise - 45 * 60_000);
    expect(days[1].legal[1]).toBe(days[1].sun.sunset + 15 * 60_000);
  });

  it('accounts for gun-season pressure, with an opening-day midday bump', () => {
    const plain = build(wx()).days;
    const opener = build(wx(), { prefs: { firearmStart: '2026-12-04', firearmEnd: '2026-12-13' } }).days;
    const later = build(wx(), { prefs: { firearmStart: '2026-11-28', firearmEnd: '2026-12-13', publicLand: true } }).days;
    expect(hourAt(opener, 1, 12).score).toBeGreaterThan(hourAt(plain, 1, 12).score); // opening day midday
    expect(hourAt(later, 1, 7).score).toBeLessThan(hourAt(plain, 1, 7).score);
    expect(hourAt(later, 1, 7).factors.some((f) => f.key === 'hunting_pressure')).toBe(true);
    expect(huntingPressure(Date.UTC(2026, 11, 20, 18), { firearmStart: '2026-11-28', firearmEnd: '2026-12-13', tz: TZ }).multiplier).toBe(1);
  });

  it('flags swirling wind when it shifts or gusts', () => {
    const steady = build(wx()).days;
    const shifty = build(wx((h, lh) => { h.windDirDeg = lh % 6 < 3 ? 315 : 180; })).days;
    const wSteady = hourAt(steady, 1, 8).factors.find((f) => f.key === 'wind')!;
    const wShifty = hourAt(shifty, 1, 8).factors.find((f) => f.key === 'wind')!;
    expect(wShifty.score).toBeLessThan(wSteady.score);
    expect(wShifty.detail).toMatch(/swirl/);
  });

  it('rewards fresh snow and snow cover in the cold', () => {
    const plain = build(wx()).days;
    const snowy = build(wx((h, lh, d) => {
      if (d === 0 && lh >= 18) h.snowIn = 0.3;
      if (d >= 1) h.snowDepthIn = 4;
    })).days;
    const s = hourAt(snowy, 1, 15);
    expect(s.score).toBeGreaterThan(hourAt(plain, 1, 15).score);
    expect(s.factors.some((f) => f.key === 'snow')).toBe(true);
    expect(hourAt(snowy, 1, 7).notes.join(' ')).toMatch(/Fresh snow/);
  });

  it('stretches morning movement in fog', () => {
    const clear = build(wx()).days;
    const foggy = build(wx((h, lh) => { if (lh < 12) { h.weatherCode = 45; h.visibilityM = 200; } })).days;
    expect(hourAt(foggy, 1, 9).score).toBeGreaterThan(hourAt(clear, 1, 9).score);
  });

  it('does not treat a steady, below-average barometer as stormy (cold clear morning)', () => {
    // ~29.64 inHg steady, cold and clear — the Percy Priest morning that was under-scored.
    const cold = build(wx((h) => { h.pressureHpa = 1004; h.tempF = 26; h.cloudCover = 8; h.windMph = 4; h.gustMph = 6; h.weatherCode = 1; })).days;
    const dawn = hourAt(cold, 1, 7);
    const pr = dawn.factors.find((f) => f.key === 'pressure')!;
    expect(pr.score).toBeGreaterThanOrEqual(0.8);
    expect(pr.detail).toMatch(/steady/);
    expect(pr.detail).not.toMatch(/stormy|Low pressure/i);
    // A cold, clear, calm dawn in the second rut / late season should read as a strong morning.
    expect(dawn.score).toBeGreaterThanOrEqual(80);
  });

  it('calibrates the score to the property\'s own trail-cam activity', () => {
    // Deer logged in daylight on steady pressure (the conditions this synthetic forecast runs in).
    const cond: SightingConditions = { tempF: 30, tempChange24h: 0, windMph: 4, windDirDeg: 315, pressureHpa: 1018, pressureTrend3h: 0, cloudCover: 30, moonIllumination: 0.3, minutesFromSunrise: 60, minutesFromSunset: -600 };
    const sightings: Sighting[] = Array.from({ length: 16 }, (_, i) => ({
      id: `s${i}`, camera_id: null, deer_id: null, taken_at: new Date(NOW - i * DAY).toISOString(), time_source: 'stamp', photo_path: null, kind: 'buck', status: 'confirmed', ai: null, weather: cond, notes: '',
    }));
    const plain = hourAt(build(wx()).days, 1, 7);
    const learned = hourAt(build(wx(), { sightings }).days, 1, 7);
    expect(learned.score).toBeGreaterThan(plain.score);
    expect(learned.factors.some((f) => f.key === 'activity_learned')).toBe(true);
  });

  it('uses a local peak gobbling date for turkey', () => {
    expect(turkeyPhase(Date.UTC(2026, 3, 1), 44).key).not.toBe('peakgobble');
    expect(turkeyPhase(Date.UTC(2026, 3, 1), 44, '04-03').key).toBe('peakgobble');
  });
});
