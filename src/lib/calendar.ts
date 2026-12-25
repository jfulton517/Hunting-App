// Email a hunting partner (e.g. a spouse) a calendar invite for the good hunting days coming up.
// Free and backend-free: we build a standard iCalendar (.ics) invite and hand it to the device —
// the native share sheet (which lets you pick Mail and addresses nothing to us) or a `mailto:`
// pre-addressed to saved contacts. The invite's events drop onto their calendar when they open it.
import type { DayForecast } from './forecast';
import { huntability, type Species } from './scoring';
import { goodUpcomingDays, type Contact } from './share';
import { formatDay, formatTime } from './time';

/** iCalendar escaping for text values (RFC 5545 §3.3.11). */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** A UTC timestamp as iCalendar wants it: 20261225T124500Z. */
function icsTime(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export interface InviteOpts {
  species: Species;
  placeName: string;
  tz: string;
  /** Who the invite is from (shown as organizer); optional. */
  organizerEmail?: string;
  /** Hours before the window to pop a reminder (default 12). */
  reminderHours?: number;
  now?: number;
}

/**
 * A complete .ics invite with one event per good upcoming day. Returns null when there are no good
 * days to invite to. Times are absolute UTC, so the event lands at the right local time anywhere.
 */
export function huntInviteIcs(days: DayForecast[], opts: InviteOpts): string | null {
  const good = goodUpcomingDays(days);
  if (!good.length) return null;
  const animal = opts.species === 'turkey' ? '🦃' : '🦌';
  const stamp = icsTime(opts.now ?? Date.now());
  const reminder = Math.round((opts.reminderHours ?? 12) * 60);
  const lines: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HuntCoach//Hunt forecast//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const d of good) {
    const win = d.best ?? d.morning ?? d.evening!;
    const when = formatDay(d.midnight + 12 * 3600e3, opts.tz, { weekday: 'long', month: 'short', day: 'numeric' });
    const windowText = `${formatTime(win.start, opts.tz)}–${formatTime(win.end, opts.tz)}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:huntcoach-${d.key}-${esc(opts.placeName)}@huntcoach`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsTime(win.start)}`,
      `DTEND:${icsTime(win.end)}`,
      `SUMMARY:${esc(`${animal} Hunt ${opts.placeName} — ${huntability(d.score)}/10`)}`,
      `DESCRIPTION:${esc(`${when}: a great day to hunt ${opts.placeName} (${huntability(d.score)}/10). Best window ${windowText}. Forecast by HuntCoach.`)}`,
      `LOCATION:${esc(opts.placeName)}`,
    );
    if (opts.organizerEmail) lines.push(`ORGANIZER:mailto:${opts.organizerEmail}`);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`Good day to hunt ${opts.placeName}`)}`, `TRIGGER:-PT${reminder}M`, 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** A short plain-text summary of the good days, for the email body. */
export function inviteSummary(days: DayForecast[], opts: Pick<InviteOpts, 'species' | 'placeName' | 'tz'>): string {
  const good = goodUpcomingDays(days);
  if (!good.length) return '';
  const animal = opts.species === 'turkey' ? '🦃' : '🦌';
  const rows = good.map((d) => {
    const win = d.best ?? d.morning ?? d.evening!;
    const when = formatDay(d.midnight + 12 * 3600e3, opts.tz, { weekday: 'long', month: 'short', day: 'numeric' });
    return `• ${when}: ${huntability(d.score)}/10, best ${formatTime(win.start, opts.tz)}–${formatTime(win.end, opts.tz)}`;
  });
  return `${animal} Good hunting days coming up at ${opts.placeName}:\n${rows.join('\n')}\n\nCalendar invite attached. — via HuntCoach`;
}

/** A `mailto:` link pre-addressed to contacts' emails, with subject and body filled in. */
export function mailtoHref(emails: string[], subject: string, body: string): string {
  const to = emails.map((e) => e.trim()).filter(Boolean).join(',');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Email a calendar invite for the good upcoming days. Prefers the native share sheet with the .ics
 * attached (pick Mail there); otherwise downloads the .ics and opens a pre-addressed email so it can
 * be attached. Returns how it was shared. Never throws. Returns 'none' when there are no good days.
 */
export async function emailHuntInvite(days: DayForecast[], opts: InviteOpts, contacts: Contact[] = []): Promise<'share' | 'mailto' | 'none'> {
  const ics = huntInviteIcs(days, opts);
  if (!ics) return 'none';
  const emails = contacts.map((c) => c.email || '').filter(Boolean);
  const subject = `Good hunting days at ${opts.placeName}`;
  const body = inviteSummary(days, opts);
  try {
    const file = new File([ics], 'hunt-days.ics', { type: 'text/calendar' });
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { canShare?: (d: unknown) => boolean }) : undefined;
    if (nav?.canShare?.({ files: [file] }) && typeof nav.share === 'function') {
      await nav.share({ files: [file], title: subject, text: body });
      return 'share';
    }
    // Fall back: download the invite, then open the email so they can attach it.
    if (typeof document !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hunt-days.ics';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    window.location.href = mailtoHref(emails, subject, body);
    return 'mailto';
  } catch {
    return 'none';
  }
}
