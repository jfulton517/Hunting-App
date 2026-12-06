// Behaviour taken from published deer and turkey field studies (see docs/research.md).
import { describe, expect, it } from 'vitest';
import { buildForecast } from './forecast';
import { huntingPressure, turkeyPressure, WEEKDAY_MOVEMENT } from './scoring';
import { DAY, HOUR, localMidnight, localParts } from './time';
import type { HourWeather } from './weather';

const TZ = 'America/Chicago';
const LAT = 36.0;
const LON = -86.5;

function hours(now: number, tweak?: (h: HourWeather, localHour: number) => void): HourWeather[] {
  const start = localMidnight(now, TZ) - 2 * DAY;
  return Array.from({ length: 24 * 6 }, (_, i) => {
    const h: HourWeather = { time: start + i * HOUR, tempF: 45, humidity: 70, pressureHpa: 1018, windMph: 4, gustMph: 7, windDirDeg: 315, precipIn: 0, precipProb: 0, snowIn: 0, cloudCover: 20, weatherCode: 1 };
    tweak?.(h, localParts(h.time, TZ).hour);
    return h;
  });
}
const build = (now: number, species: 'deer' | 'turkey', tweak?: (h: HourWeather, lh: number) => void, extra: Partial<Parameters<typeof buildForecast>[0]> = {}) =>
  buildForecast({ lat: LAT, lon: LON, species, weather: { timezone: TZ, hours: hours(now, tweak), fetchedAt: now }, normals: null, days: 3, now, ...extra }).days;
const at = (days: ReturnType<typeof build>, d: number, h: number) => days[d].hours.find((x) => localParts(x.t, TZ).hour === h)!;

describe('deer: what GPS-collar studies found', () => {
  const OCT = Date.UTC(2026, 9, 1, 15);
  it('the moon barely moves the score', () => {
    const days = build(OCT, 'deer');
    const moon = at(days, 1, 7).factors.find((f) => f.key === 'moon')!;
    expect(moon.score).toBeGreaterThanOrEqual(0.75);
    expect(moon.score).toBeLessThanOrEqual(0.85);
    const sol = at(days, 1, 7).factors.find((f) => f.key === 'solunar')!;
    expect(sol.score).toBeGreaterThanOrEqual(0.75);
  });

  it('weekend hunting pressure lowers daylight movement into midweek, Thu/Fri best', () => {
    const prefs = { deerSeasons: [['2026-09-26', '2027-01-15']] as [string, string][], publicLand: true, tz: TZ };
    const day = (iso: string) => huntingPressure(Date.parse(`${iso}T18:00:00Z`), prefs).multiplier;
    expect(day('2026-10-09')).toBe(1); // Friday
    expect(day('2026-10-11')).toBeLessThan(day('2026-10-10')); // Sunday < Saturday
    expect(day('2026-10-12')).toBeLessThan(day('2026-10-14')); // Monday < Wednesday
    expect(huntingPressure(Date.parse('2026-08-02T18:00:00Z'), prefs).multiplier).toBe(1); // closed season
    expect(WEEKDAY_MOVEMENT[0]).toBeCloseTo(0.85);
  });

  it('pressure costs more at midday than at dawn', () => {
    const SUN = Date.UTC(2026, 9, 11, 15); // a Sunday
    const prefs = { deerSeasons: [['2026-09-26', '2027-01-15']] as [string, string][], publicLand: true };
    const open = build(SUN, 'deer', undefined, { prefs });
    const closed = build(SUN, 'deer');
    const dawnLoss = at(closed, 0, 7).score - at(open, 0, 7).score;
    const noonLoss = (at(closed, 0, 12).score - at(open, 0, 12).score) / Math.max(1, at(closed, 0, 12).score);
    expect(noonLoss).toBeGreaterThan(dawnLoss / Math.max(1, at(closed, 0, 7).score));
  });

  it('in the rut, mid-morning holds up (bucks peak ~2 h after sunrise)', () => {
    const PRE = Date.UTC(2026, 9, 1, 15);
    const RUT = Date.UTC(2026, 10, 10, 15);
    const early = build(PRE, 'deer');
    const rut = build(RUT, 'deer');
    const ratio = (d: ReturnType<typeof build>) => at(d, 1, 9).activity / at(d, 1, 7).activity;
    expect(ratio(rut)).toBeGreaterThan(ratio(early));
  });
});

describe('turkey: what gobbling studies found', () => {
  const APR = Date.UTC(2027, 3, 8, 15);
  it('gobbling drops once wind passes about 6 mph', () => {
    const calm = at(build(APR, 'turkey'), 1, 6);
    const breezy = at(build(APR, 'turkey', (h) => { h.windMph = 9; h.gustMph = 12; }), 1, 6);
    expect(breezy.factors.find((f) => f.key === 'wind')!.score).toBeLessThanOrEqual(0.7);
    expect(breezy.score).toBeLessThan(calm.score);
  });
  it('rain cuts the score hard, and warm mornings score lower than cool ones', () => {
    const dry = at(build(APR, 'turkey'), 1, 6);
    const rain = at(build(APR, 'turkey', (h) => { h.precipIn = 0.05; h.weatherCode = 61; }), 1, 6);
    expect(rain.score).toBeLessThan(dry.score * 0.85);
    const warm = at(build(APR, 'turkey', (h) => { h.tempF = 78; }), 1, 6);
    expect(warm.score).toBeLessThan(dry.score);
  });
  it('the open season quiets gobbling, most on public-land weekends', () => {
    const prefs = { turkeySeasons: [['2027-04-03', '2027-05-16']] as [string, string][], tz: TZ };
    const sat = Date.parse('2027-04-10T15:00:00Z');
    const wed = Date.parse('2027-04-07T15:00:00Z');
    expect(turkeyPressure(Date.parse('2027-03-20T15:00:00Z'), prefs).multiplier).toBe(1);
    expect(turkeyPressure(wed, prefs).multiplier).toBeLessThan(1);
    expect(turkeyPressure(sat, { ...prefs, publicLand: true }).multiplier).toBeLessThan(turkeyPressure(wed, { ...prefs, publicLand: true }).multiplier);
  });
});
