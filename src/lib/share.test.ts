import { describe, expect, it } from 'vitest';
import { bestUpcomingDay, dayShareText, headsUpText, smsHref } from './share';
import type { DayForecast } from './forecast';

const DAY = 86400e3;
const BASE = Date.UTC(2026, 11, 24, 6); // Dec 24 2026
const TZ = 'America/Chicago';

const mkDay = (over: Partial<DayForecast>): DayForecast =>
  ({
    key: 'k', midnight: BASE, leadDays: 1, sun: {} as never, moon: {} as never, moonEvents: [], solunar: [] as never,
    phase: {} as never, hours: [], score: 84, morning: { start: BASE + 6.5 * 3600e3, end: BASE + 8.5 * 3600e3, score: 84 },
    evening: null, best: { start: BASE + 6.5 * 3600e3, end: BASE + 8.5 * 3600e3, score: 84 }, estimated: false,
    confidence: 'high', summary: null, normal: null, tempAnomaly: null, highlights: [], legal: [BASE, BASE + DAY],
    windDir: { morning: 315, evening: null },
    ...over,
  }) as DayForecast;

describe('share text', () => {
  it('summarizes a day with score and best window', () => {
    const t = dayShareText(mkDay({}), TZ, 'deer', 'Percy Priest');
    expect(t).toContain('Percy Priest');
    expect(t).toContain('8.4/10');
    expect(t).toMatch(/best window/);
    expect(t).toContain('HuntCoach');
  });

  it('writes an advance heads-up for a partner', () => {
    const t = headsUpText(mkDay({}), TZ, 'deer', 'Percy Priest');
    expect(t).toMatch(/Heads up/i);
    expect(t).toContain('8.4/10');
  });
});

describe('bestUpcomingDay', () => {
  it('picks the highest-scoring upcoming day above the threshold', () => {
    const days = [
      mkDay({ leadDays: 0, score: 95 }), // today — excluded by minLead
      mkDay({ leadDays: 1, score: 72, midnight: BASE + DAY }),
      mkDay({ leadDays: 2, score: 88, midnight: BASE + 2 * DAY }),
      mkDay({ leadDays: 3, score: 60, midnight: BASE + 3 * DAY }), // below threshold
    ];
    expect(bestUpcomingDay(days)!.leadDays).toBe(2);
  });

  it('returns null when nothing clears the bar, and ignores estimated days', () => {
    expect(bestUpcomingDay([mkDay({ leadDays: 2, score: 55 })])).toBeNull();
    expect(bestUpcomingDay([mkDay({ leadDays: 2, score: 90, estimated: true })])).toBeNull();
  });

  it('breaks ties by the sooner day', () => {
    const days = [
      mkDay({ leadDays: 4, score: 80, midnight: BASE + 4 * DAY }),
      mkDay({ leadDays: 2, score: 80, midnight: BASE + 2 * DAY }),
    ];
    expect(bestUpcomingDay(days)!.leadDays).toBe(2);
  });
});

describe('smsHref', () => {
  it('addresses recipients and encodes the body', () => {
    const href = smsHref(['(615) 555-0142', '+1 615 555 0199'], 'Good day Thu!');
    expect(href).toMatch(/^sms:6155550142,\+16155550199\?&body=/);
    expect(href).toContain(encodeURIComponent('Good day Thu!'));
  });
  it('works with no recipient', () => {
    expect(smsHref([], 'hi')).toBe('sms:?&body=hi');
  });
});
