import { describe, expect, it } from 'vitest';
import { turkeySetup } from './turkeySetup';

describe('turkey setup', () => {
  const base = { t: Date.UTC(2027, 3, 12, 11), lat: 35.93, lon: -86.18, sunrise: Date.UTC(2027, 3, 12, 11, 30), legalStart: Date.UTC(2027, 3, 12, 11), rainChance: 10 };
  it('uses the roost, the sun and the wind', () => {
    const a = turkeySetup({ ...base, roost: { dirDeg: 45, yards: 260, source: 'marked' }, windFromDeg: 315, windMph: 6 });
    const text = a.lines.map((l) => l.text).join(' ');
    expect(text).toMatch(/Roost about 260 yards NE/);
    expect(text).toMatch(/Walk in from the SW/);
    expect(text).toMatch(/sun will be in the (E|ENE|ESE)\b/);
    expect(text).toMatch(/hear gobbles best from birds to the NW/);
  });
  it('handles no roost, wind and rain', () => {
    const a = turkeySetup({ ...base, roost: null, windFromDeg: 200, windMph: 18, rainChance: 70 });
    const text = a.lines.map((l) => l.text).join(' ');
    expect(text).toMatch(/No roost marked/);
    expect(text).toMatch(/Windy/);
    expect(text).toMatch(/Rain likely/);
  });
});
