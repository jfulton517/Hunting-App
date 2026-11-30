import { describe, expect, it } from 'vitest';
import { meatCare } from './meatCare';

describe('meat care after a harvest', () => {
  it('urges fast cooling on a warm day', () => {
    const c = meatCare('deer', 68);
    expect(c.urgency).toBe('hot');
    expect(c.headline).toMatch(/fast/);
    const text = c.sections.flatMap((s) => s.steps.map((x) => x.text)).join(' ');
    expect(text).toMatch(/1–2 hours/);
    expect(text).toMatch(/Warm day \(68°F\): the meat/);
    expect(text).toMatch(/CWD/);
  });
  it('allows hanging on a cool night', () => {
    const c = meatCare('deer', 38);
    expect(c.urgency).toBe('cool');
    expect(c.sections[1].steps[0].text).toMatch(/hang overnight/);
  });
  it('has turkey-specific steps', () => {
    const c = meatCare('turkey', 55);
    const text = c.sections.flatMap((s) => s.steps.map((x) => x.text)).join(' ');
    expect(text).toMatch(/beard and spurs/);
    expect(text).toMatch(/breast/);
    expect(c.urgency).toBe('warm');
  });
  it('works without a temperature', () => {
    expect(meatCare('deer', null).urgency).toBe('unknown');
  });
});
