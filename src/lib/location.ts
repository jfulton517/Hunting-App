import { isNative } from './native';
export interface Place {
  lat: number;
  lon: number;
  name: string;
  source: 'gps' | 'search';
}

/** Native GPS in the iPhone app (one permission prompt, better accuracy than the web view's). */
async function nativePosition(high: boolean, timeout: number, maximumAge: number) {
  const { Geolocation } = await import('@capacitor/geolocation');
  let perm = await Geolocation.checkPermissions();
  if (perm.location !== 'granted') perm = await Geolocation.requestPermissions({ permissions: ['location'] });
  if (perm.location === 'denied') throw new Error('Location is turned off for HuntCoach. Turn it on in Settings → HuntCoach → Location, or search for a place instead.');
  const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: high, timeout, maximumAge });
  return p.coords;
}

export function getDevicePosition(): Promise<{ lat: number; lon: number }> {
  if (isNative())
    return nativePosition(false, 15000, 10 * 60 * 1000).then(
      (c) => ({ lat: c.latitude, lon: c.longitude }),
      (e) => Promise.reject(new Error((e as Error).message.includes('Settings') ? (e as Error).message : 'Could not get your location. Try again or search for a place.')),
    );
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Location is not available on this device.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? 'Location permission was denied. Search for a place instead, or allow location in your browser settings.'
              : 'Could not get your location. Try again or search for a place.',
          ),
        ),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 },
    );
  });
}

/** Best-effort place name for coordinates (falls back to coordinates). */
export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  const fallback = `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  try {
    const q = new URLSearchParams({ latitude: String(lat), longitude: String(lon), localityLanguage: 'en' });
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${q}`);
    if (!res.ok) return fallback;
    const j = await res.json();
    const parts = [j.city || j.locality, j.principalSubdivisionCode?.split('-').pop() || j.principalSubdivision].filter(Boolean);
    return parts.length ? parts.join(', ') : fallback;
  } catch {
    return fallback;
  }
}

export interface SearchResult {
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

/** US ZIP code → place (free Zippopotam.us lookup, no key). */
async function searchZip(zip: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const res = await fetch(`https://api.zippopotam.us/us/${zip}`, { signal });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error('ZIP lookup failed');
  const j = await res.json();
  return (j.places ?? []).map((p: { 'place name': string; 'state abbreviation': string; latitude: string; longitude: string }) => ({
    name: p['place name'],
    detail: `${p['state abbreviation']} ${zip}`,
    lat: Number(p.latitude),
    lon: Number(p.longitude),
  }));
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const zip = query.trim().match(/^(\d{5})(?:-\d{4})?$/);
  if (zip) return searchZip(zip[1], signal);
  const q = new URLSearchParams({ name: query, count: '8', language: 'en', format: 'json' });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${q}`, { signal });
  if (!res.ok) throw new Error('Place search failed');
  const j = await res.json();
  return (j.results ?? []).map((r: { name: string; admin1?: string; admin2?: string; country_code?: string; latitude: number; longitude: number }) => ({
    name: r.name,
    detail: [r.admin2, r.admin1, r.country_code].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

/** A fresh, high-accuracy GPS fix (for marking blood and hit sites while tracking). */
export function getPrecisePosition(): Promise<{ lat: number; lon: number; accuracy: number }> {
  if (isNative())
    return nativePosition(true, 20000, 0).then(
      (c) => ({ lat: c.latitude, lon: c.longitude, accuracy: c.accuracy }),
      (e) => Promise.reject(new Error((e as Error).message.includes('Settings') ? (e as Error).message : 'No GPS fix yet. Try again, or tap the map instead.')),
    );
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Location is not available on this device.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED ? 'Location permission was denied. Allow it in your phone settings, or tap the map instead.' : 'No GPS fix yet. Try again, or tap the map instead.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

export interface LiveFix {
  lat: number;
  lon: number;
  accuracy: number;
}

/**
 * Follow the device's position (native GPS in the iPhone app). Calls onFix on every update;
 * returns a function that stops watching.
 */
export function watchDevicePosition(onFix: (f: LiveFix) => void, onError: (message: string) => void): () => void {
  const denied = 'Location is off for HuntCoach. Turn it on in your phone’s settings to see where you are on the map.';
  if (isNative()) {
    let id: string | null = null;
    let stopped = false;
    (async () => {
      try {
        const { Geolocation } = await import('@capacitor/geolocation');
        let perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted') perm = await Geolocation.requestPermissions({ permissions: ['location'] });
        if (perm.location === 'denied') return onError(denied);
        const w = await Geolocation.watchPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 }, (p, err) => {
          if (err || !p) return onError('No GPS fix yet. Step into the open and try again.');
          onFix({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy });
        });
        if (stopped) await Geolocation.clearWatch({ id: w });
        else id = w;
      } catch {
        onError('Couldn’t get your location.');
      }
    })();
    return () => {
      stopped = true;
      if (id) void import('@capacitor/geolocation').then(({ Geolocation }) => Geolocation.clearWatch({ id: id! }));
    };
  }
  if (!('geolocation' in navigator)) {
    onError('Location is not available on this device.');
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (p) => onFix({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
    (e) => onError(e.code === e.PERMISSION_DENIED ? denied : 'No GPS fix yet. Step into the open and try again.'),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}
