// Supabase Edge Function: a partner taps the "I'm in" link from an invite. Records the RSVP and
// queues a push back to the hunter (via scheduled_alerts, which send-alerts delivers) so it also
// shows in the app's notification bell. Public (token in the link); deploy with --no-verify-jwt.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const page = (title: string, msg: string, status = 200) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>${title}</title>` +
      `<body style="font-family:-apple-system,system-ui,sans-serif;background:#0b0c0b;color:#eee;display:grid;place-items:center;height:100vh;margin:0;text-align:center">` +
      `<div style="max-width:28rem;padding:2rem"><h1 style="color:#e8662a">${title}</h1><p style="font-size:1.1rem;line-height:1.5">${msg}</p></div>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
  );

Deno.serve(async (req) => {
  const q = new URL(req.url).searchParams;
  const token = q.get('u');
  const dayKey = q.get('d');
  const name = (q.get('n') || '').slice(0, 60);
  if (!token || !dayKey) return page('Something went wrong', 'That link is missing information.', 400);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: prof } = await sb.from('profiles').select('user_id').filter('settings->>shareToken', 'eq', token).maybeSingle();
  if (!prof) return page('Link expired', 'That invite link is no longer active.', 404);
  const userId = (prof as { user_id: string }).user_id;

  const { data: inv } = await sb.from('hunt_invites').select('place_name, title').eq('user_id', userId).eq('day_key', dayKey).maybeSingle();
  const label = inv ? `${(inv as { title: string }).title}` : dayKey;

  await sb.from('invite_rsvps').insert({ user_id: userId, day_key: dayKey, responder: name || null, label });
  await sb.from('scheduled_alerts').insert({
    user_id: userId,
    kind: 'rsvp',
    dedupe_key: `rsvp:${dayKey}:${name}:${Date.now()}`,
    send_at: new Date().toISOString(),
    title: `👍 ${name || 'Someone'} is in`,
    body: label,
    url: './',
  });

  return page("You're in! 🦌", `We let ${inv ? 'them' : 'the hunter'} know you're planning to hunt. See you out there.`);
});
