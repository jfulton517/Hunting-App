// Supabase Edge Function: once a week, email each opted-in user's crew the good hunting days coming
// up, as a calendar invite (.ics) with a one-tap "I'm in" RSVP link per day. Run daily by pg_cron
// with the CRON_SECRET header; it sends at most once per ISO week per user (invite_email_log).
// Needs RESEND_API_KEY and RESEND_FROM (a verified sender). No AI, so only the email provider's cost.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const icsTime = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function b64utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** ISO-8601 week key, e.g. 2026-W52 — the unit the weekly email is deduped by. */
function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

interface Invite {
  day_key: string;
  place_name: string;
  title: string;
  location: string;
  start_ms: number;
  end_ms: number;
}

function buildIcs(invites: Invite[]): string {
  const stamp = icsTime(Date.now());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HuntCoach//Hunt forecast//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const v of invites) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:huntcoach-${esc(v.day_key)}-${esc(v.place_name)}@huntcoach`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsTime(Number(v.start_ms))}`,
      `DTEND:${icsTime(Number(v.end_ms))}`,
      `SUMMARY:${esc(v.title)}`,
      `DESCRIPTION:${esc(`A great day to hunt ${v.place_name}. Forecast by HuntCoach.`)}`,
      `LOCATION:${esc(v.location || v.place_name)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function emailBody(invites: Invite[], base: string, token: string, name: string): string {
  const fmt = (ms: number) => new Date(Number(ms)).toUTCString();
  const rows = invites.map((v) => {
    const link = `${base}/functions/v1/rsvp?u=${encodeURIComponent(token)}&d=${encodeURIComponent(v.day_key)}&n=${encodeURIComponent(name)}`;
    return `• ${v.title}\n  ${fmt(v.start_ms)}\n  I'm in → ${link}`;
  });
  return `Good hunting days coming up at ${invites[0].place_name}:\n\n${rows.join('\n\n')}\n\nThe calendar invite is attached. — via HuntCoach`;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'Forbidden' }, 403);
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('RESEND_FROM');
  if (!resendKey || !from) return json({ error: 'RESEND_API_KEY / RESEND_FROM not set' }, 500);
  const base = Deno.env.get('SUPABASE_URL')!;
  const sb = createClient(base, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: users, error } = await sb.from('profiles').select('user_id, settings').filter('settings->>inviteEmailWeekly', 'eq', 'true');
  if (error) return json({ error: error.message }, 500);
  const week = isoWeek(new Date());
  let sent = 0;

  for (const u of (users as { user_id: string; settings: Record<string, unknown> }[]) ?? []) {
    const s = u.settings ?? {};
    const token = s.shareToken as string | undefined;
    const contacts = ((s.huntingContacts as { name: string; email?: string }[]) ?? []).filter((c) => c.email);
    if (!token || !contacts.length) continue;

    const { data: invites } = await sb.from('hunt_invites').select('day_key, place_name, title, location, start_ms, end_ms').eq('user_id', u.user_id).gte('end_ms', Date.now()).order('start_ms', { ascending: true });
    const list = (invites as Invite[] | null) ?? [];
    if (!list.length) continue;

    // At most once per ISO week: the unique (user_id, iso_week) insert fails if we already sent.
    const { error: logErr } = await sb.from('invite_email_log').insert({ user_id: u.user_id, iso_week: week });
    if (logErr) continue;

    const attachment = b64utf8(buildIcs(list));
    for (const c of contacts) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${resendKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [c.email],
          subject: `Good hunting days at ${list[0].place_name}`,
          text: emailBody(list, base, token, c.name || ''),
          attachments: [{ filename: 'hunt-days.ics', content: attachment }],
        }),
      });
      if (res.ok) sent++;
    }
  }

  return json({ ok: true, sent });
});
