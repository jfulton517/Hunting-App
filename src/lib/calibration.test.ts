import { describe, expect, it } from 'vitest';
import { MIN_SAMPLE, placeCalibration } from './calibration';
import type { Sighting, SightingConditions } from './data/types';

const COND = (over: Partial<SightingConditions> = {}): SightingConditions => ({
  tempF: 30,
  tempChange24h: 0,
  windMph: 4,
  windDirDeg: 315,
  pressureHpa: 1018,
  pressureTrend3h: 0,
  cloudCover: 20,
  moonIllumination: 0.3,
  minutesFromSunrise: 60, // daylight (dawn bin)
  minutesFromSunset: -600,
  ...over,
});

let id = 0;
const sighting = (c: SightingConditions | null, kind: Sighting['kind'] = 'buck'): Sighting => ({
  id: `s${id++}`,
  camera_id: 'cam1',
  deer_id: null,
  taken_at: new Date(Date.UTC(2026, 11, 12, 13)).toISOString(),
  time_source: 'stamp',
  photo_path: null,
  kind,
  status: 'confirmed',
  ai: null,
  weather: c,
  notes: '',
});

describe('placeCalibration', () => {
  it('returns null below the minimum sample', () => {
    const few = Array.from({ length: MIN_SAMPLE - 1 }, () => sighting(COND()));
    expect(placeCalibration(few, 'deer')).toBeNull();
  });

  it('nudges up conditions the property favors, and marks a note', () => {
    // A property where daylight deer show up on cold, steady-pressure mornings (the Percy Priest case).
    const obs = Array.from({ length: 16 }, () => sighting(COND({ tempChange24h: -8, pressureTrend3h: 0 })));
    const cal = placeCalibration(obs, 'deer')!;
    expect(cal).not.toBeNull();
    expect(cal.sample).toBe(16);
    const favored = cal.factor({ pressureTrend3h: 0, tempChange24h: -8 }); // steady + cold
    expect(favored).toBeGreaterThan(1);
    expect(favored).toBeLessThanOrEqual(1.12);
    expect(cal.note({ pressureTrend3h: 0, tempChange24h: -8 })).toMatch(/cold|steady/);
  });

  it('ignores night sightings and the wrong species', () => {
    const night = Array.from({ length: 20 }, () => sighting(COND({ minutesFromSunrise: -300, minutesFromSunset: 400 })));
    expect(placeCalibration(night, 'deer')).toBeNull();
    const turkeys = Array.from({ length: 20 }, () => sighting(COND(), 'hen'));
    expect(placeCalibration(turkeys, 'deer')).toBeNull();
  });

  it('keeps the nudge within the cap', () => {
    const obs = Array.from({ length: 30 }, () => sighting(COND({ tempChange24h: -12, pressureTrend3h: 0 })));
    const cal = placeCalibration(obs, 'deer')!;
    for (const c of [{ pressureTrend3h: 0, tempChange24h: -12 }, { pressureTrend3h: -3, tempChange24h: 10 }]) {
      const fdot = cal.factor(c);
      expect(fdot).toBeGreaterThanOrEqual(0.88);
      expect(fdot).toBeLessThanOrEqual(1.12);
    }
  });
});
