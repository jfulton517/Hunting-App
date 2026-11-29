// Supabase Edge Function: send due push alerts (night-before "top sit", daylight mature buck).
// Called every 10 minutes by a pg_cron job with the CRON_SECRET header. It reads alerts that
// are due, sends them to every phone the user turned notifications on for, and marks them sent.
// No AI here, so it costs nothing beyond the free Supabase tier.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import webpush from 'npm:web-push@3.6.7';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'Forbidden' }, 403);
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return json({ error: 'VAPID keys are not set' }, 500);
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://example.com', pub, priv);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const now = new Date();
  // Skip alerts more than 3 hours overdue (a "tonight" alert sent at noon tomorrow is useless).
  const { data: due, error } = await sb
    .from('scheduled_alerts')
    .select('*')
    .is('sent_at', null)
    .lte('send_at', now.toISOString())
    .gte('send_at', new Date(now.getTime() - 3 * 3600e3).toISOString())
    .limit(200);
  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  let failed = 0;
  const subsCache = new Map<string, { id: string; endpoint: string; p256dh: string; auth: string }[]>();
  for (const a of due ?? []) {
    let subs = subsCache.get(a.user_id);
    if (!subs) {
      const r = await sb.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', a.user_id);
      subs = r.data ?? [];
      subsCache.set(a.user_id, subs);
    }
    const payload = JSON.stringify({ title: a.title, body: a.body, url: a.url, tag: a.kind });
    for (const s of subs) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: 'high' });
        sent++;
      } catch (e) {
        failed++;
        const code = (e as { statusCode?: number }).statusCode;
        // The phone turned notifications off or the app was removed: forget this subscription.
        if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('id', s.id);
      }
    }
    await sb.from('scheduled_alerts').update({ sent_at: now.toISOString() }).eq('id', a.id);
  }
  // Tidy up: old alerts aren't needed.
  await sb.from('scheduled_alerts').delete().lt('send_at', new Date(now.getTime() - 14 * 86400e3).toISOString());
  return json({ due: due?.length ?? 0, sent, failed });
});
