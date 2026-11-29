import { describe, expect, it } from 'vitest';
import { hasAreaData, rateArea, sanitizeArea, withArea } from './area';

describe('area rating from public harvest data', () => {
  it('returns nothing without data', () => {
    expect(rateArea(null, 'deer')).toBeNull();
    expect(rateArea({ county: 'Rutherford' }, 'deer')).toBeNull();
    expect(hasAreaData({ disease: 'none' })).toBe(false);
  });

  it('is neutral for a typical county', () => {
    const r = rateArea({ harvest: 1800, antlered: 780, antlerless: 1020, areaSqMi: 600 }, 'deer')!;
    expect(r.factor).toBeGreaterThan(0.97);
    expect(r.factor).toBeLessThan(1.03);
    expect(r.buckShare).toBeCloseTo(0.433, 2);
  });

  it('rates a high-density, rising, big-buck county above a low one with EHD', () => {
    const good = rateArea({ harvest: 4200, antlered: 1900, areaSqMi: 600, trendPct: 12, trophy: 'high' }, 'deer')!;
    const poor = rateArea({ harvest: 700, antlered: 300, areaSqMi: 600, trendPct: -25, disease: 'ehd' }, 'deer')!;
    expect(good.factor).toBeGreaterThan(1.08);
    expect(poor.factor).toBeLessThan(0.9);
    expect(good.rating).toBeGreaterThan(poor.rating);
    expect(good.factor).toBeLessThanOrEqual(1.15);
    expect(poor.factor).toBeGreaterThanOrEqual(0.85);
    expect(poor.reasons.join(' ')).toMatch(/EHD/);
  });

  it('uses turkey harvest for turkey', () => {
    expect(rateArea({ harvest: 4000, areaSqMi: 600 }, 'turkey')).toBeNull();
    expect(rateArea({ turkeyHarvest: 720, areaSqMi: 600, turkeyTrendPct: 10 }, 'turkey')!.factor).toBeGreaterThan(1.05);
  });

  it('applies the factor to a score', () => {
    expect(withArea(60, 1.1)).toBe(66);
    expect(withArea(95, 1.15)).toBe(100);
    expect(withArea(60, null)).toBe(60);
  });

  it('cleans up AI output', () => {
    const a = sanitizeArea({ harvest: '1,931', trendPct: '-8%', trophy: 'huge', disease: 'cwd', sources: [{ title: 'TWRA', url: 'https://tn.gov/twra' }, { url: 'javascript:alert(1)' }] });
    expect(a.harvest).toBe(1931);
    expect(a.trendPct).toBe(-8);
    expect(a.trophy).toBeNull();
    expect(a.disease).toBe('cwd');
    expect(a.sources).toEqual([{ title: 'TWRA', url: 'https://tn.gov/twra' }]);
  });
});
