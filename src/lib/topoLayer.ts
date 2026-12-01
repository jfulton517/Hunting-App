// Topo map layer that shows tiles saved for offline use first (iPhone app), then the live server.
import L from 'leaflet';
import { isNative } from './native';
import { storedTile } from './offlineTiles';

/**
 * A tile layer that shows saved tiles first (iPhone app only), then the live server.
 * On the web it's a plain tile layer; the service worker already handles saved tiles there.
 */
export function topoTileLayer(url: string, options: L.TileLayerOptions): L.TileLayer {
  if (!isNative()) return L.tileLayer(url, options);
  const Layer = L.TileLayer.extend({
    createTile(this: L.TileLayer, coords: L.Coords, done: L.DoneCallback) {
      const img = document.createElement('img');
      img.alt = '';
      img.setAttribute('role', 'presentation');
      const live = (this as unknown as { getTileUrl(c: L.Coords): string }).getTileUrl(coords);
      img.onload = () => done(undefined, img);
      img.onerror = () => done(new Error('tile'), img);
      storedTile(live)
        .then((blob) => {
          if (!blob) return void (img.src = live);
          const u = URL.createObjectURL(blob);
          img.addEventListener('load', () => URL.revokeObjectURL(u), { once: true });
          img.src = u;
        })
        .catch(() => (img.src = live));
      return img;
    },
  });
  return new (Layer as unknown as new (u: string, o: L.TileLayerOptions) => L.TileLayer)(url, options);
}

