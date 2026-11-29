import { describe, expect, it } from 'vitest';
import type { Stand } from './data/types';
import { scentAdvice, scentLaws, signedDiff, thermalAt } from './scentCoach';
import { HOUR } from './time';

const SR = Date.UTC(2026, 10, 30, 12, 40);
const SS = Date.UTC(2026, 10, 30, 22, 35);
const field: Stand = { id: 'f', name: 'Ground Blind - Field', place_id: null, lat: 35.931, lon: -86.181, facing: 'NW', winds: ['W', 'NW', 'N'], kind: 'blind', notes: '' };
const tree: Stand = { id: 't', name: 'Tree Stand', place_id: null, lat: 35.935, lon: -86.18, facing: 'S', winds: ['SE', 'S', 'SW'], kind: 'stand', notes: '' };

describe('wind & scent coach', () => {
  it('points the scent cone downwind and says which way to turn', () => {
    const a = scentAdvice({ windFromDeg: 315, windMph: 9, gustMph: 13, t: SR + 5 * HOUR, sunrise: SR, sunset: SS, heading: 0, stands: [field, tree], here: { lat: 35.93, lon: -86.18 } });
    expect(a.scentToDeg).toBe(135);
    expect(a.driver).toBe('wind');
    expect(a.steady).toBe(true);
    expect(a.headline).toMatch(/from the NW.*drifts SE/);
    expect(a.turn!.text).toBe('Turn left 45° to face into the wind.');
    expect(a.stands[0].stand.id).toBe('f');
    expect(a.stands[0].ok).toBe(true);
    expect(a.stands[1].ok).toBe(false);
    expect(a.stands[0].distance).toMatch(/yd/);
    expect(a.approach).toMatch(/Walk in from the SE/);
  });

  it('widens the cone and leans on thermals in light or gusty air', () => {
    const calm = scentAdvice({ windFromDeg: 200, windMph: 2, gustMph: 4, t: SR + 30 * 60_000, sunrise: SR, sunset: SS });
    expect(calm.driver).toBe('thermals');
    expect(calm.thermal).toBe('falling');
    expect(calm.coneHalf).toBeGreaterThanOrEqual(60);
    const shifty = scentAdvice({ windFromDeg: 270, windMph: 8, gustMph: 10, windFromDeg3h: 180, t: SR + 5 * HOUR, sunrise: SR, sunset: SS });
    expect(shifty.steady).toBe(false);
    expect(shifty.tips.join(' ')).toMatch(/shifted 90°/);
  });

  it('knows the thermal cycle', () => {
    expect(thermalAt(SR - HOUR, SR, SS)).toBe('falling');
    expect(thermalAt(SR + 2 * HOUR, SR, SS)).toBe('switching');
    expect(thermalAt(SR + 5 * HOUR, SR, SS)).toBe('rising');
    expect(thermalAt(SS - HOUR, SR, SS)).toBe('switching');
    expect(thermalAt(SS, SR, SS)).toBe('falling');
    expect(signedDiff(350, 10)).toBe(20);
    expect(signedDiff(10, 350)).toBe(-20);
  });

  it('lists Tennessee scent and bait laws first', () => {
    const tn = scentLaws('TN');
    expect(tn[0].text).toMatch(/urine/);
    expect(tn.some((l) => /Bait Privilege/.test(l.text))).toBe(true);
    expect(scentLaws(null).length).toBe(3);
  });
});
