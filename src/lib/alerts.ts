// Build push alerts: the night-before "best sit tomorrow" alert, and a heads-up when a mature
// buck walks past a camera in daylight. The server sends them; these functions decide what.
import type { Camera, Deer, Sighting, Stand } from './data/types';
import type { DayForecast } from './forecast';
import { isMatureSighting } from './maturity';
import type { AlertRow } from './push';
import { huntability, type Species } from './scoring';
import { formatDay, formatTime, HOUR } from './time';
import type { TopSit } from './topSits';
import { groupVisits } from './visits';
import { compass } from './weather';

const WIN = { am: 'Morning', midday: 'All day', pm: 'Evening' } as const;

/** One alert per evening for the next `nights` nights, about the best sit the following day. */
export function nightBeforeAlerts(sits: TopSit[], days: DayForecast[], tz: string, alertTime: string, now: number, nights = 3): AlertRow[] {
  const [h, m] = alertTime.split(':').map(Number);
  const out: AlertRow[] = [];
  for (let i = 0; i < days.length - 1 && out.length < nights; i++) {
    const tonight = days[i];
    const tomorrow = days[i + 1];
    const sendAt = tonight.midnight + (h || 19) * HOUR + (m || 0) * 60_000;
    if (sendAt <= now) continue;
    const best = sits.filter((s) => s.dayKey === tomorrow.key).sort((a, b) => b.rating - a.rating)[0];
    if (!best) continue;
    const where = best.stand ? best.stand.name : 'your best setup for the wind';
    const score = (Math.max(10, best.rating) / 10).toFixed(1);
    const bits = [
      `${WIN[best.window]} ${formatTime(best.start, tz)}–${formatTime(best.end, tz)}`,
      best.windDeg != null ? `${compass(best.windDeg)} wind${best.windOk ? ' ✓' : ''}` : null,
      best.evidence?.daylight ? `mature buck on camera ${best.evidence.daylight}× in daylight` : null,
    ].filter(Boolean);
    out.push({
      kind: 'night_before',
      dedupe_key: `night:${tonight.key}`,
      send_at: new Date(sendAt).toISOString(),
      title: `${formatDay(tomorrow.midnight + 12 * HOUR, tz)}: ${where} (${score}/10)`,
      body: `${bits.join(' · ')}. Tap for the plan.`,
      url: './',
    });
  }
  return out;
}

/**
 * Automatic "good day coming up" notifications: for each strong upcoming day this week, a push
 * that fires a couple of evenings ahead (so you — and whoever you hunt with — can plan for it).
 * The server sends these on its own, even when the app is closed; one per day (deduped by day).
 */
export function goodDayAlerts(
  days: DayForecast[],
  tz: string,
  species: Species,
  placeName: string,
  alertTime: string,
  now: number,
  opts: { minScore?: number; leadDays?: number; max?: number } = {},
): AlertRow[] {
  const minScore = opts.minScore ?? 70; // ~7.0/10, "Excellent"
  const leadDays = opts.leadDays ?? 2; // notify this many days before the good day
  const max = opts.max ?? 2;
  const [h, m] = alertTime.split(':').map(Number);
  const animal = species === 'turkey' ? '🦃' : '🦌';
  const out: AlertRow[] = [];
  for (let i = 0; i < days.length && out.length < max; i++) {
    const d = days[i];
    if (d.estimated || d.leadDays < 1 || d.leadDays > 7 || d.score < minScore) continue;
    const win = d.best ?? d.morning ?? d.evening;
    if (!win) continue;
    const sendDay = days[Math.max(0, i - leadDays)];
    let sendAt = sendDay.midnight + (h || 19) * HOUR + (m || 0) * 60_000;
    if (sendAt <= now) sendAt = now + 60_000; // lead time already passed — still send ahead of the day itself
    if (sendAt >= d.midnight + 12 * HOUR) continue; // never after the morning of the day it's about
    const when = formatDay(d.midnight + 12 * HOUR, tz, { weekday: 'long' });
    out.push({
      kind: 'good_day',
      dedupe_key: `goodday:${d.key}`,
      send_at: new Date(sendAt).toISOString(),
      title: `${animal} ${when} looks great at ${placeName} (${huntability(d.score)}/10)`,
      body: `Best window ${formatTime(win.start, tz)}–${formatTime(win.end, tz)}. Plan to hunt — and give your crew a heads-up.`,
      url: './',
    });
  }
  return out;
}

/**
 * New daylight visits by a mature (or target) buck in the last `withinH` hours. Bursts of photos
 * count once; each visit alerts once (the server ignores a repeated key).
 */
export function daylightBuckAlerts(opts: {
  sightings: Sighting[];
  deer: Deer[];
  cameras: Camera[];
  stands: Stand[];
  matureAge: number;
  isDaylight: (t: number) => boolean;
  now: number;
  withinH?: number;
}): AlertRow[] {
  const { now } = opts;
  const deerById = new Map(opts.deer.map((d) => [d.id, d]));
  const recent = opts.sightings.filter((s) => {
    const t = Date.parse(s.taken_at);
    if (now - t > (opts.withinH ?? 36) * HOUR || t > now + HOUR) return false;
    const d = s.deer_id ? deerById.get(s.deer_id) : null;
    return isMatureSighting(s, deerById, opts.matureAge) || (!!d && d.is_target && d.status === 'active');
  });
  const out: AlertRow[] = [];
  for (const v of groupVisits(recent)) {
    const t = Date.parse(v.lead.taken_at);
    const daylight = v.lead.weather
      ? v.lead.weather.minutesFromSunrise >= -30 && v.lead.weather.minutesFromSunset >= -30
      : opts.isDaylight(t);
    if (!daylight) continue;
    const d = v.lead.deer_id ? deerById.get(v.lead.deer_id) : null;
    const cam = opts.cameras.find((c) => c.id === v.lead.camera_id);
    const stand = cam?.stand_id ? opts.stands.find((s) => s.id === cam.stand_id) : null;
    const who = d ? `${d.name}${d.is_target ? ' ★' : ''}` : 'A mature buck';
    const ago = Math.round((now - t) / HOUR);
    out.push({
      kind: 'daylight_buck',
      dedupe_key: `buck:${v.photos[0].id}`,
      send_at: new Date(now).toISOString(),
      title: `${who} in daylight${cam ? ` on ${cam.name}` : ''}`,
      body: `${ago <= 1 ? 'Within the last hour' : `${ago} hours ago`}${stand ? `. That camera watches ${stand.name}` : ''}. Check Top sits for when to hunt him.`,
      url: './',
    });
  }
  return out.slice(-5);
}

