// "Go to my location" button for Leaflet maps: zooms to you, shows a blue dot with a GPS accuracy
// circle, and keeps following you as you walk until tapped off.
import L from 'leaflet';
import { watchDevicePosition, type LiveFix } from './location';

const ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>`;

export interface LocateOptions {
  /** Zoom to use for the first fix (keeps the current zoom if it's already closer) */
  zoom?: number;
  /** Called with the first fix after turning on (e.g. to show the public land you're standing on) */
  onFirstFix?: (f: LiveFix) => void | Promise<void>;
  onError?: (message: string) => void;
}

export function addLocateControl(map: L.Map, opts: LocateOptions = {}): () => void {
  const layer = L.layerGroup().addTo(map);
  let stop: (() => void) | null = null;
  let first = true;
  let dot: L.CircleMarker | null = null;
  let ring: L.Circle | null = null;
  let button: HTMLAnchorElement | null = null;

  const setActive = (on: boolean, waiting = false) => {
    if (!button) return;
    button.classList.toggle('on', on);
    button.classList.toggle('waiting', waiting);
    button.title = on ? 'Stop following my location' : 'Go to my location';
    button.setAttribute('aria-pressed', String(on));
  };
  const turnOff = () => {
    stop?.();
    stop = null;
    layer.clearLayers();
    dot = ring = null;
    setActive(false);
  };
  const turnOn = () => {
    first = true;
    setActive(true, true);
    stop = watchDevicePosition(
      (f) => {
        const ll: L.LatLngExpression = [f.lat, f.lon];
        if (!dot) {
          ring = L.circle(ll, { radius: f.accuracy, color: '#2f80ed', weight: 1, opacity: 0.6, fillColor: '#2f80ed', fillOpacity: 0.12, interactive: false }).addTo(layer);
          dot = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 2.5, fillColor: '#2f80ed', fillOpacity: 1, interactive: false }).addTo(layer);
        } else {
          dot.setLatLng(ll);
          ring!.setLatLng(ll).setRadius(f.accuracy);
        }
        if (first) {
          first = false;
          setActive(true);
          // After the map has moved (so map layers know to load the new area).
          map.once('moveend', () => void opts.onFirstFix?.(f));
          map.setView(ll, Math.max(map.getZoom(), opts.zoom ?? 15));
        }
      },
      (msg) => {
        opts.onError?.(msg);
        if (first) turnOff();
      },
    );
  };

  const Control = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const box = L.DomUtil.create('div', 'leaflet-bar locate-control');
      button = L.DomUtil.create('a', 'locate-btn', box) as HTMLAnchorElement;
      button.href = '#';
      button.setAttribute('role', 'button');
      button.innerHTML = ICON;
      setActive(false);
      L.DomEvent.disableClickPropagation(box);
      L.DomEvent.on(button, 'click', (e) => {
        L.DomEvent.preventDefault(e);
        if (stop) turnOff();
        else turnOn();
      });
      return box;
    },
  });
  const control = new Control().addTo(map);
  return () => {
    turnOff();
    control.remove();
    layer.remove();
  };
}

/** Wait (up to `ms`) until every layer has finished loading, so "what am I standing on" is right. */
export async function whenLoaded(statuses: (() => string | undefined)[], ms = 10000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < ms && statuses.some((s) => s() === 'loading')) await new Promise((r) => setTimeout(r, 250));
}
