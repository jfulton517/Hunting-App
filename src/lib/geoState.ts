// Which US state (and county) a location is in, for rut timing and season rules.
// Uses BigDataCloud's free client-side reverse geocoder (no key) and remembers the answer.
import { useEffect, useState } from 'react';
import { load, save } from './storage';

export interface GeoRegion {
  state: string | null; // USPS code, e.g. "TN"
  county: string | null;
}

const key = (lat: number, lon: number) => `region:${lat.toFixed(2)},${lon.toFixed(2)}`;

export function cachedRegion(lat: number, lon: number): GeoRegion | null {
  return load<GeoRegion | null>(key(lat, lon), null);
}

export async function lookupRegion(lat: number, lon: number, signal?: AbortSignal): Promise<GeoRegion> {
  const hit = cachedRegion(lat, lon);
  if (hit) return hit;
  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&localityLanguage=en`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Location lookup failed (${res.status})`);
  const j = (await res.json()) as { countryCode?: string; principalSubdivisionCode?: string; localityInfo?: { administrative?: { name: string; adminLevel?: number }[] } };
  const code = j.countryCode === 'US' && j.principalSubdivisionCode?.startsWith('US-') ? j.principalSubdivisionCode.slice(3) : null;
  const county = j.localityInfo?.administrative?.find((a) => a.adminLevel === 6 || /County|Parish/.test(a.name))?.name ?? null;
  const r = { state: code, county };
  save(key(lat, lon), r);
  return r;
}

/** State and county for a place; null while unknown (offline the first time). */
export function useRegion(lat: number | null, lon: number | null): GeoRegion | null {
  const [r, setR] = useState<GeoRegion | null>(() => (lat != null && lon != null ? cachedRegion(lat, lon) : null));
  useEffect(() => {
    if (lat == null || lon == null) return;
    const hit = cachedRegion(lat, lon);
    setR(hit);
    if (hit) return;
    const ctrl = new AbortController();
    lookupRegion(lat, lon, ctrl.signal)
      .then(setR)
      .catch(() => {});
    return () => ctrl.abort();
  }, [lat, lon]);
  return r;
}
