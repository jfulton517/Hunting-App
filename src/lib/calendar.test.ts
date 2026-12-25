import { describe, expect, it } from 'vitest';
import { huntInviteIcs, inviteSummary, mailtoHref } from './calendar';
import type { DayForecast } from './forecast';

const DAY = 86400e3;
const BASE = Date.UTC(2026, 11, 24, 6);
const TZ = 'America/Chicago';

const mkDay = (over: Partial<DayForecast>): DayForecast =>
  ({
    key: 'k', midnight: BASE, leadDays: 1, estimated: false, score: 84,
    morning: { start: BASE + 12.5 * 3600e3, end: BASE + 14.5 * 3600e3, score: 84 }, evening: null,
    best: { start: BASE + 12.5 * 3600e3, end: BASE + 14.5 * 3600e3, score: 84 },
    windDir: { morning: 315, evening: null },
    ...over,
  }) as DayForecast;

describe('huntInviteIcs', () => {
  it('builds a valid invite with one event per good day', () => {
    const days = [
      mkDay({ key: 'a', leadDays: 1, score: 84, midnight: BASE }),
      mkDay({ key: 'b', leadDays: 2, score: 60, midnight: BASE + DAY }), // below threshold, skipped
      mkDay({ key: 'c', leadDays: 3, score: 90, midnight: BASE + 3 * DAY, best: { start: BASE + 3 * DAY + 13 * 3600e3, end: BASE + 3 * DAY + 15 * 3600e3, score: 90 } }),
    ];
    const ics = huntInviteIcs(days, { species: 'deer', placeName: 'Percy Priest', tz: TZ, now: BASE });
    expect(ics).toBeTruthy();
    expect(ics!.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics!.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect((ics!.match(/BEGIN:VEVENT/g) || []).length).toBe(2);
    expect(ics).toContain('SUMMARY:🦌 Hunt Percy Priest — 8.4/10');
    expect(ics).toContain('DTSTART:20261224T183000Z'); // 12:30 CST = 18:30 UTC
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('\r\n'); // CRLF line endings
  });

  it('escapes commas and includes an organizer when given', () => {
    const ics = huntInviteIcs([mkDay({ score: 85 })], { species: 'deer', placeName: 'North 40, back gate', tz: TZ, organizerEmail: 'me@example.com' });
    expect(ics).toContain('North 40\\, back gate');
    expect(ics).toContain('ORGANIZER:mailto:me@example.com');
  });

  it('returns null when there are no good upcoming days', () => {
    expect(huntInviteIcs([mkDay({ score: 50 })], { species: 'deer', placeName: 'X', tz: TZ })).toBeNull();
    expect(huntInviteIcs([mkDay({ score: 95, estimated: true })], { species: 'deer', placeName: 'X', tz: TZ })).toBeNull();
  });
});

describe('inviteSummary', () => {
  it('lists each good day with score and window', () => {
    const s = inviteSummary([mkDay({ score: 84 })], { species: 'deer', placeName: 'Percy Priest', tz: TZ });
    expect(s).toContain('Percy Priest');
    expect(s).toContain('8.4/10');
    expect(s).toContain('Calendar invite attached');
  });
});

describe('mailtoHref', () => {
  it('addresses recipients and encodes subject and body', () => {
    const href = mailtoHref([' a@x.com ', 'b@y.com'], 'Good days', 'line1\nline2');
    expect(href).toMatch(/^mailto:a@x\.com,b@y\.com\?/);
    expect(href).toContain('subject=Good%20days');
    expect(href).toContain(encodeURIComponent('line1\nline2'));
  });
});
