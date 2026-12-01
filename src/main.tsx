import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { isNative } from './lib/native';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support: cache the app shell so it opens in the field with no signal.
// The iPhone app bundles every file already (and iOS app web views don't run service workers).
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    // After each update, save every screen's files (some load only when opened) so the whole
    // app works later with no signal, even screens not opened yet.
    setTimeout(() => warmOfflineCache().catch(() => {}), 4000);
  });
}

async function warmOfflineCache() {
  if (!('caches' in window) || !navigator.onLine) return;
  const list: string[] = await (await fetch('./precache.json', { cache: 'no-cache' })).json();
  const cache = await caches.open('huntcast-v6');
  for (const f of list) {
    const url = new URL('./' + f, location.href).href;
    if (!(await cache.match(url, { ignoreVary: true }))) await cache.add(url);
  }
}
