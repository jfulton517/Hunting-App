// Share a hunting forecast by text message. Builds a short, SMS-friendly summary of a day (or the
// week's best day) and hands it to the device: the native share sheet when available, otherwise a
// pre-filled `sms:` link. Nothing is sent by us — the hunter taps send in their own Messages app —
// so saved phone numbers never leave the device through a server of ours.
import type { DayForecast } from './forecast';
import type { Species } from './scoring';
import { huntability } from './scoring';
import { formatDay, formatTime, HOUR } from './time';
import { compass } from './weather';

export interface Contact {
  name: string;
  phone: string;
  /** Optional — only needed to email a calendar invite. */
  email?: string;
}

const animalOf = (s: Species) => (s === 'turkey' ? '🦃' : '🦌');

function windowText(day: DayForecast, tz: string): { text: string | null; win: DayForecast['best'] } {
  const win = day.best ?? day.morning ?? day.evening ?? null;
  if (!win) return { text: null, win: null };
  const dir = win === day.evening ? day.windDir.evening : day.windDir.morning ?? day.windDir.evening;
  return { text: `${formatTime(win.start, tz)}–${formatTime(win.end, tz)}${dir != null ? ` ${compass(dir)} wind` : ''}`, win };
}

/** A concise, SMS-friendly summary of one day's forecast. */
export function dayShareText(day: DayForecast, tz: string, species: Species, placeName: string): string {
  const when = formatDay(day.midnight + 12 * HOUR, tz); // local day label, e.g. "Thu Dec 25"
  const { text: win } = windowText(day, tz);
  const bits = [`${animalOf(species)} ${placeName} — ${when}: ${huntability(day.score)}/10`, win ? `best window ${win}` : null].filter(Boolean);
  return `${bits.join('. ')}. (via HuntCoach)`;
}

/** A heads-up that an upcoming day looks good — written to send to a hunting partner in advance. */
export function headsUpText(day: DayForecast, tz: string, species: Species, placeName: string): string {
  const when = formatDay(day.midnight + 12 * HOUR, tz);
  const { text: win } = windowText(day, tz);
  const lead = `${when} looks like a great day to hunt ${placeName} — ${huntability(day.score)}/10${win ? `, best ${win}` : ''}.`;
  return `${animalOf(species)} Heads up: ${lead} (via HuntCoach)`;
}

export interface UpcomingOpts {
  /** Lowest 0–100 day score worth a heads-up (default 70 ≈ 7.0/10, "Excellent"). */
  minScore?: number;
  /** Only look this many days out (default 7). */
  withinDays?: number;
  /** Earliest lead day to flag; 1 = tomorrow onward, so "in advance" excludes today (default 1). */
  minLead?: number;
}

/** All real (non-estimated) upcoming days worth telling someone about, soonest first. */
export function goodUpcomingDays(days: DayForecast[], opts: UpcomingOpts = {}): DayForecast[] {
  const minScore = opts.minScore ?? 70;
  const withinDays = opts.withinDays ?? 7;
  const minLead = opts.minLead ?? 1;
  return days
    .filter((d) => !d.estimated && d.leadDays >= minLead && d.leadDays <= withinDays && d.score >= minScore && (d.best || d.morning || d.evening))
    .sort((a, b) => a.midnight - b.midnight);
}

/** The best real (non-estimated) upcoming day worth telling someone about, or null. */
export function bestUpcomingDay(days: DayForecast[], opts: UpcomingOpts = {}): DayForecast | null {
  const cands = goodUpcomingDays(days, opts);
  if (!cands.length) return null;
  // Highest score, and the soonest when two tie.
  return cands.reduce((a, b) => (b.score > a.score || (b.score === a.score && b.midnight < a.midnight) ? b : a));
}

/** A `sms:` link, optionally pre-addressed to one or more recipients, with the message pre-filled. */
export function smsHref(phones: string[], body: string): string {
  const to = phones.map((p) => p.replace(/[^\d+]/g, '')).filter(Boolean).join(',');
  // The `?&body=` form is the most widely supported across iOS and Android.
  return `sms:${to}?&body=${encodeURIComponent(body)}`;
}

/**
 * Send a forecast by text. With saved contacts, opens Messages pre-addressed to them; otherwise
 * uses the native share sheet when available, falling back to an empty-recipient `sms:` link.
 * Returns how it was shared (useful for tests / telemetry); never throws.
 */
export async function shareForecast(text: string, contacts: Contact[] = []): Promise<'sms' | 'share' | 'none'> {
  const phones = contacts.map((c) => c.phone).filter(Boolean);
  try {
    if (phones.length) {
      window.location.href = smsHref(phones, text);
      return 'sms';
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ text });
      return 'share';
    }
    window.location.href = smsHref([], text);
    return 'sms';
  } catch {
    return 'none';
  }
}
