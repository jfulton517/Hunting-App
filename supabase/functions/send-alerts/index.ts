// Supabase Edge Function: send due push alerts (night-before "top sit", daylight mature buck).
// Called every 10 minutes by a pg_cron job with the CRON_SECRET header. It reads alerts that
// are due, sends them to every phone the user turned notifications on for, and marks them sent.
// Web/PWA phones get web push (VAPID). The iPhone app gets Apple push (APNs), which needs the
// secrets APNS_KEY (the .p8 file contents), APNS_KEY_ID, APNS_TEAM_ID and APNS_BUNDLE_ID.
// No AI here, so it costs nothing beyond the free Supabase tier.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import webpush from 'npm:web-push@3.6.7';

// ---------------------------------------------------------------- Apple push (APNs)

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

let apnsJwt: { token: string; at: number } | null = null;

/** Provider token for APNs: an ES256 JWT signed with the team's .p8 key (valid up to an hour). */
async function apnsToken(): Promise<string | null> {
  const pem = Deno.env.get('APNS_KEY');
  const keyId = Deno.env.get('APNS_KEY_ID');
  const teamId = Deno.env.get('APNS_TEAM_ID');
  if (!pem || !keyId || !teamId) return null;
  if (apnsJwt && Date.now() - apnsJwt.at < 40 * 60e3) return apnsJwt.token;
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = new TextEncoder();
  const head = b64url(enc.encode(JSON.stringify({ alg: 'ES256', kid: keyId })));
  const claims = b64url(enc.encode(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`));
  apnsJwt = { token: `${head}.${claims}.${b64url(sig)}`, at: Date.now() };
  return apnsJwt.token;
}

/** Send one alert to an iPhone app install. Returns 'gone' when the token is no longer valid. */
async function sendApns(deviceToken: string, a: { title: string; body: string; url?: string | null; kind: string }): Promise<'ok' | 'gone'> {
  const jwt = await apnsToken();
  const topic = Deno.env.get('APNS_BUNDLE_ID') ?? 'io.github.jfulton517.huntcoach';
  if (!jwt) throw new Error('APNs secrets are not set');
  const payload = JSON.stringify({ aps: { alert: { title: a.title, body: a.body }, sound: 'default', 'thread-id': a.kind }, url: a.url ?? './' });
  const send = (host: string) =>
    fetch(`https://${host}/3/device/${deviceToken}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${jwt}`,
        'apns-topic': topic,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'apns-expiration': String(Math.floor(Date.now() / 1000) + 6 * 3600),
        'content-type': 'application/json',
      },
      body: payload,
    });
  // TestFlight and App Store builds use production; builds run from Xcode use the sandbox.
  let res = await send('api.push.apple.com');
  if (res.status === 400) {
    const reason = (await res.json().catch(() => ({}))).reason;
    if (reason === 'BadDeviceToken') res = await send('api.sandbox.push.apple.com');
  }
  if (res.status === 200) return 'ok';
  if (res.status === 410) return 'gone';
  const reason = (await res.json().catch(() => ({}))).reason ?? res.status;
  if (reason === 'BadDeviceToken' || reason === 'Unregistered') return 'gone';
  throw new Error(`APNs ${reason}`);
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'Forbidden' }, 403);
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  const webPushReady = !!(pub && priv);
  if (webPushReady) webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://example.com', pub!, priv!);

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
      if (s.endpoint.startsWith('apns:')) {
        try {
          if ((await sendApns(s.endpoint.slice(5), a)) === 'gone') {
            // The app was deleted or notifications were turned off: forget this phone.
            await sb.from('push_subscriptions').delete().eq('id', s.id);
            failed++;
          } else sent++;
        } catch {
          failed++;
        }
        continue;
      }
      if (!webPushReady) {
        failed++;
        continue;
      }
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
