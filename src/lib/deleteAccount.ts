// Permanently delete the signed-in account (App Store requirement), or erase what's saved on
// this phone. The server removes the login, every row the user owns and their photos.
import { supabase } from './data/store';

/** Wipe everything HuntCoach saved on this phone: settings, offline records, photos, maps. */
export async function eraseThisPhone(): Promise<void> {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('huntcast:') || k.startsWith('huntcoach:') || k.startsWith('sb-')) localStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
  try {
    sessionStorage.clear();
  } catch {
    /* ignore */
  }
  try {
    const dbs = (await indexedDB.databases?.()) ?? [];
    await Promise.all(dbs.map((d) => d.name && new Promise((r) => {
      const req = indexedDB.deleteDatabase(d.name!);
      req.onsuccess = req.onerror = req.onblocked = () => r(null);
    })));
  } catch {
    /* ignore */
  }
  try {
    if ('caches' in window) for (const k of await caches.keys()) if (k.startsWith('huntcoach') || k.startsWith('huntcast')) await caches.delete(k);
  } catch {
    /* ignore */
  }
}

export async function deleteAccount(): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Accounts aren’t switched on.');
  const { error } = await sb.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
  if (error) {
    let msg = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) msg = body.error;
    } catch {
      /* keep the generic message */
    }
    throw new Error(navigator.onLine ? msg : 'You need a signal to delete your account.');
  }
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  await eraseThisPhone();
}
