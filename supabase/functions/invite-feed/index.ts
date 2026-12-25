// Supabase Edge Function: a private, subscribable calendar feed of a user's good hunting days.
// A partner subscribes once (webcal://.../invite-feed?u=<token>) and the days appear on their
// calendar and refresh automatically. Public (no login) but unguessable by the token; deploy with
// --no-verify-jwt. Reads the user's hunt_invites with the service role. No AI, no cost.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const icsTime = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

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
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HuntCoach//Hunt forecast//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:HuntCoach good days'];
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
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(`Good day to hunt ${v.place_name}`)}`,
      'TRIGGER:-PT12H',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('u');
  if (!token) return new Response('Missing token', { status: 400 });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: prof } = await sb.from('profiles').select('user_id').filter('settings->>shareToken', 'eq', token).maybeSingle();
  if (!prof) return new Response('Not found', { status: 404 });
  const { data: invites } = await sb
    .from('hunt_invites')
    .select('day_key, place_name, title, location, start_ms, end_ms')
    .eq('user_id', (prof as { user_id: string }).user_id)
    .gte('end_ms', Date.now())
    .order('start_ms', { ascending: true });
  const ics = buildIcs((invites as Invite[] | null) ?? []);
  return new Response(ics, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="huntcoach.ics"',
      'cache-control': 'public, max-age=1800',
    },
  });
});
