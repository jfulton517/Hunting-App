// Automatic weekly hunt invites: shared helpers for the calendar-feed subscription, the weekly
// email, and the RSVP-back links. Pure and backend-agnostic so it stays testable — the Supabase
// writes live in inviteSync.ts and the edge functions under supabase/functions/.
import type { DayForecast } from './forecast';
import type { NotifItem } from './notifications';
import { huntability, type Species } from './scoring';
import { goodUpcomingDays } from './share';

/** One good day, flattened for storage and for building calendar events. */
export interface InviteEvent {
  dayKey: string;
  title: string;
  location: string;
  startMs: number;
  endMs: number;
  score: number;
}

/** Flatten the good upcoming days into invite events (one per day worth telling someone about). */
export function inviteEvents(days: DayForecast[], species: Species, placeName: string): InviteEvent[] {
  const animal = species === 'turkey' ? '🦃' : '🦌';
  return goodUpcomingDays(days).map((d) => {
    const win = d.best ?? d.morning ?? d.evening!;
    return {
      dayKey: d.key,
      title: `${animal} Hunt ${placeName} — ${huntability(d.score)}/10`,
      location: placeName,
      startMs: win.start,
      endMs: win.end,
      score: d.score,
    };
  });
}

const trimBase = (base: string) => base.replace(/\/$/, '');

/** Subscribable calendar-feed URL (https form). */
export function inviteFeedUrl(base: string, token: string): string {
  return `${trimBase(base)}/functions/v1/invite-feed?u=${encodeURIComponent(token)}`;
}

/** The same feed as a `webcal:` link, which opens straight into Apple/Google Calendar's subscribe flow. */
export function webcalFeedUrl(base: string, token: string): string {
  return inviteFeedUrl(base, token).replace(/^https?:/, 'webcal:');
}

/** The "I'm in" link a recipient taps to RSVP; it records the yes and pushes the owner a notification. */
export function rsvpUrl(base: string, token: string, dayKey: string, name?: string): string {
  const q = new URLSearchParams({ u: token, d: dayKey });
  if (name) q.set('n', name);
  return `${trimBase(base)}/functions/v1/rsvp?${q.toString()}`;
}

/** A fresh, hard-to-guess sharing token for a user's feed and RSVP links. */
export function newShareToken(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** A row from the invite_rsvps table (a partner tapped "I'm in"). */
export interface RsvpRow {
  id: string;
  responder: string | null;
  label: string | null;
  created_at: string;
}

/** Turn RSVP rows into notification-feed items for the bell. */
export function rsvpNotifications(rows: RsvpRow[]): NotifItem[] {
  return rows.map((r) => ({
    id: `rsvp:${r.id}`,
    kind: 'rsvp' as const,
    icon: '✅',
    title: `${r.responder?.trim() || 'Someone'} is in`,
    body: r.label?.trim() || 'Tapped "I\'m in" on a hunt invite.',
    at: Date.parse(r.created_at) || 0,
  }));
}
