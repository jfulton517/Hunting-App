// Push notifications: subscribe this phone and store the subscription in the account, so the
// server can send alerts even when the app is closed. iPhones need the app added to the Home
// Screen (iOS 16.4+) before notifications are allowed.
// In the iPhone app, alerts go through Apple's push service (APNs) instead of web push.
import { VAPID_PUBLIC_KEY } from '../config';
import { supabase } from './data/store';
import { isNative } from './native';
import { load, save } from './storage';

const APNS_KEY = 'push:apns-token';
const nativePush = async () => (await import('@capacitor/push-notifications')).PushNotifications;

/** Ask iOS for a device token (shows the permission prompt the first time). */
async function nativeToken(): Promise<string> {
  const P = await nativePush();
  let perm = await P.checkPermissions();
  if (perm.receive !== 'granted') perm = await P.requestPermissions();
  if (perm.receive !== 'granted') throw new Error('Notifications are off for HuntCoach. Turn them on in Settings → HuntCoach → Notifications.');
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Couldn’t reach Apple’s notification service. Check your signal and try again.')), 20000);
    const done = () => {
      clearTimeout(timer);
      void ok.then((h) => h.remove());
      void bad.then((h) => h.remove());
    };
    const ok = P.addListener('registration', (t) => {
      done();
      resolve(t.value);
    });
    const bad = P.addListener('registrationError', (e) => {
      done();
      reject(new Error(e.error || 'Notifications couldn’t be turned on.'));
    });
    void P.register();
  });
}

export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function pushState(): Promise<PushState> {
  if (isNative()) {
    const perm = await (await nativePush()).checkPermissions();
    if (perm.receive === 'denied') return 'denied';
    return perm.receive === 'granted' && load<string | null>(APNS_KEY, null) ? 'on' : 'off';
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIos() && !standalone() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

export async function enablePush(): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Alerts need an account.');
  if (isNative()) {
    const token = await nativeToken();
    const { error } = await sb.from('push_subscriptions').upsert({ endpoint: `apns:${token}`, p256dh: 'apns', auth: 'apns', device: 'iPhone app' }, { onConflict: 'endpoint' });
    if (error) throw new Error(error.message);
    save(APNS_KEY, token);
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications were not allowed. You can allow them in your phone settings for this app.');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const device = `${isIos() ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer'}`;
  const { error } = await sb.from('push_subscriptions').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device }, { onConflict: 'endpoint' });
  if (error) throw new Error(error.message);
}

export async function disablePush(): Promise<void> {
  if (isNative()) {
    const token = load<string | null>(APNS_KEY, null);
    if (token) await supabase()?.from('push_subscriptions').delete().eq('endpoint', `apns:${token}`);
    save(APNS_KEY, null);
    try {
      await (await nativePush()).unregister();
    } catch {
      /* older iOS plugin versions: nothing to undo */
    }
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase()?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export interface AlertRow {
  kind: 'night_before' | 'daylight_buck' | 'good_day';
  dedupe_key: string;
  send_at: string;
  title: string;
  body: string;
  url?: string;
}

/** Replace this account's upcoming night-before alerts with a fresh set. */
export async function replaceNightAlerts(rows: AlertRow[]): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  await sb.from('scheduled_alerts').delete().eq('kind', 'night_before').is('sent_at', null);
  if (rows.length) {
    const { error } = await sb.from('scheduled_alerts').upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: false });
    if (error) throw new Error(error.message);
  }
}

/** Replace this account's upcoming good-day alerts with a fresh set. */
export async function replaceGoodDayAlerts(rows: AlertRow[]): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  await sb.from('scheduled_alerts').delete().eq('kind', 'good_day').is('sent_at', null);
  if (rows.length) {
    const { error } = await sb.from('scheduled_alerts').upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: false });
    if (error) throw new Error(error.message);
  }
}

/** Queue alerts once (the same dedupe key is never sent twice). */
export async function queueAlerts(rows: AlertRow[]): Promise<void> {
  const sb = supabase();
  if (!sb || !rows.length) return;
  const { error } = await sb.from('scheduled_alerts').upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}
