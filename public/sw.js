// Offline support for the app itself. Forecast, stands, bucks and hunt logs are saved on the
// phone by the app; this keeps the app's own files available with no signal.
const CACHE = 'huntcast-v6';
// Script tags request files differently from install (CORS / Vary headers); match on URL only.
const MATCH = { ignoreVary: true };
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      // Also save the app's scripts and styles now, so it opens offline even if the
      // hunter never opened every screen while they had signal.
      try {
        // Every screen's files (some load only when opened), from the build's list.
        const list = await (await fetch('./precache.json', { cache: 'no-cache' })).json();
        await cache.addAll(list.map((f) => './' + f));
      } catch {
        try {
          const html = await (await fetch('./index.html', { cache: 'no-cache' })).text();
          const assets = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => './' + m[1]);
          await cache.addAll(assets);
        } catch {
          /* cached as they're used instead */
        }
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !k.startsWith('huntcoach-tiles')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Network with a time limit, so one bar of signal doesn't leave the app hanging. */
function fetchWithTimeout(request, ms) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(request).then(
      (r) => {
        clearTimeout(id);
        resolve(r);
      },
      (err) => {
        clearTimeout(id);
        reject(err);
      },
    );
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Saved USGS topo tiles (Map → Save topo for offline): network first, saved copy with no signal.
  if (req.method === 'GET' && url.hostname === 'basemap.nationalmap.gov') {
    e.respondWith(
      fetchWithTimeout(req, 5000).catch(() =>
        caches.open('huntcoach-tiles-v1').then((c) => c.match(req.url, MATCH)).then((hit) => hit || Response.error()),
      ),
    );
    return;
  }
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Built files have content hashes in their names and never change: cache first.
  if (url.pathname.includes('/assets/')) {
    e.respondWith(
      caches.match(req, MATCH).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages and other files: try the network briefly (to pick up updates), else the saved copy.
  e.respondWith(
    fetchWithTimeout(req, 4000)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, MATCH).then((r) => r || caches.match('./index.html', { ignoreVary: true, ignoreSearch: true }))),
  );
});

// Push alerts (night-before top sit, mature buck on camera in daylight).
self.addEventListener('push', (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { title: 'HuntCoach', body: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(data.title || 'HuntCoach', {
      body: data.body || '',
      icon: './icon.svg',
      badge: './icon.svg',
      tag: data.tag || 'huntcast',
      data: { url: data.url || './' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus();
      return self.clients.openWindow(url);
    }),
  );
});
