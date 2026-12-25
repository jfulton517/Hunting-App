import { describe, expect, it } from 'vitest';
import { inviteEvents, inviteFeedUrl, newShareToken, rsvpNotifications, rsvpUrl, webcalFeedUrl } from './invites';
import type { DayForecast } from './forecast';

const DAY = 86400e3;
const BASE = Date.UTC(2026, 11, 24, 6);

const mkDay = (over: Partial<DayForecast>): DayForecast =>
  ({
    key: 'k', midnight: BASE, leadDays: 1, estimated: false, score: 84,
    morning: { start: BASE + 12.5 * 3600e3, end: BASE + 14.5 * 3600e3, score: 84 }, evening: null,
    best: { start: BASE + 12.5 * 3600e3, end: BASE + 14.5 * 3600e3, score: 84 },
    windDir: { morning: 315, evening: null },
    ...over,
  }) as DayForecast;

describe('inviteEvents', () => {
  it('maps only the good upcoming days into events', () => {
    const days = [
      mkDay({ key: 'a', leadDays: 1, score: 84, midnight: BASE }),
      mkDay({ key: 'b', leadDays: 2, score: 55, midnight: BASE + DAY }), // below bar
      mkDay({ key: 'c', leadDays: 3, score: 90, midnight: BASE + 3 * DAY }),
    ];
    const ev = inviteEvents(days, 'deer', 'Percy Priest');
    expect(ev.map((e) => e.dayKey)).toEqual(['a', 'c']);
    expect(ev[0].title).toBe('🦌 Hunt Percy Priest — 8.4/10');
    expect(ev[0].location).toBe('Percy Priest');
    expect(ev[0].startMs).toBe(BASE + 12.5 * 3600e3);
  });

  it('uses the turkey glyph for turkey', () => {
    expect(inviteEvents([mkDay({ score: 85 })], 'turkey', 'Ridge')[0].title.startsWith('🦃')).toBe(true);
  });
});

describe('share links', () => {
  const base = 'https://proj.supabase.co/';
  it('builds the feed url and its webcal form', () => {
    expect(inviteFeedUrl(base, 'tok 1')).toBe('https://proj.supabase.co/functions/v1/invite-feed?u=tok%201');
    expect(webcalFeedUrl(base, 'tok1')).toBe('webcal://proj.supabase.co/functions/v1/invite-feed?u=tok1');
  });
  it('builds an rsvp url with the day and optional name', () => {
    expect(rsvpUrl(base, 'tok1', 'd3')).toBe('https://proj.supabase.co/functions/v1/rsvp?u=tok1&d=d3');
    expect(rsvpUrl(base, 'tok1', 'd3', 'Sarah K')).toContain('n=Sarah+K');
  });
});

describe('rsvpNotifications', () => {
  it('maps RSVP rows into bell items', () => {
    const items = rsvpNotifications([
      { id: '1', responder: 'Sarah', label: 'Thu Dec 25 at Percy Priest', created_at: new Date(5000).toISOString() },
      { id: '2', responder: null, label: null, created_at: new Date(9000).toISOString() },
    ]);
    expect(items[0]).toMatchObject({ id: 'rsvp:1', kind: 'rsvp', icon: '✅', title: 'Sarah is in', body: 'Thu Dec 25 at Percy Priest', at: 5000 });
    expect(items[1].title).toBe('Someone is in');
  });
});

describe('newShareToken', () => {
  it('returns a non-empty, unique-ish token', () => {
    const a = newShareToken();
    const b = newShareToken();
    expect(a).toBeTruthy();
    expect(a).not.toBe(b);
  });
});
