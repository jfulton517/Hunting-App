// Push notifications: subscribe this phone and store the subscription in the account, so the
// server can send alerts even when the app is closed. iPhones need the app added to the Home
// Screen (iOS 16.4+) before notifications are allowed.
import { VAPID_PUBLIC_KEY } from '../config';
import { supabase } from './data/store';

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
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIos() && !standalone() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

export async function enablePush(): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Alerts need an account.');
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
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase()?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export interface AlertRow {
  kind: 'night_before' | 'daylight_buck';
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

/** Queue alerts once (the same dedupe key is never sent twice). */
export async function queueAlerts(rows: AlertRow[]): Promise<void> {
  const sb = supabase();
  if (!sb || !rows.length) return;
  const { error } = await sb.from('scheduled_alerts').upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}
