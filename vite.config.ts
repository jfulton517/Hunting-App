import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Writes precache.json: every built script, style and image. The app and its service worker
 * use it to save all screens for offline use, including ones that load on demand.
 */
function precacheList(): Plugin {
  return {
    name: 'precache-list',
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => f.startsWith('assets/'));
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files) });
    },
  };
}

export default defineConfig({
  plugins: [react(), precacheList()],
  base: './',
});
