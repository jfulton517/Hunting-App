import { describe, expect, it } from 'vitest';
import { rutCalendar, rutForLocation } from './rut';
import { deerPhase } from './season';

describe('automatic rut timing', () => {
  it('uses regional dates in Tennessee', () => {
    expect(rutForLocation(35.93, -86.18, 'TN')).toMatchObject({ peak: '11-17', region: 'Middle Tennessee', confidence: 'agency' });
    expect(rutForLocation(35.6, -89.2, 'TN').region).toBe('West Tennessee');
    expect(rutForLocation(35.9, -83.9, 'TN').peak).toBe('11-25');
  });

  it('handles late Southern ruts', () => {
    expect(rutForLocation(31.2, -87.9, 'AL').peak).toBe('02-01');
    expect(rutForLocation(33.8, -90.7, 'MS').region).toMatch(/Delta/);
    // A January peak lands in the right season from early January.
    const jan = Date.UTC(2027, 0, 5, 12);
    expect(deerPhase(jan, 31.2, '02-01').key).toMatch(/lull|prerut/);
    expect(deerPhase(Date.UTC(2027, 1, 1, 12), 31.2, '02-01').key).toBe('peak');
  });

  it('falls back to latitude when the state is unknown', () => {
    const r = rutForLocation(44, -100, null);
    expect(r.confidence).toBe('estimate');
    expect(r.peak).toBe('11-12');
  });

  it('builds a calendar around the current season', () => {
    const cal = rutCalendar('11-17', Date.UTC(2026, 10, 29));
    const peak = cal.find((c) => c.key === 'peak')!;
    expect(new Date(peak.start).toISOString().slice(0, 10)).toBe('2026-11-15');
    expect(new Date(peak.end).toISOString().slice(0, 10)).toBe('2026-11-25');
    // After the second rut ends, it shows next year's.
    expect(new Date(rutCalendar('11-17', Date.UTC(2027, 0, 5)).find((c) => c.key === 'peak')!.start).getUTCFullYear()).toBe(2027);
  });
});
