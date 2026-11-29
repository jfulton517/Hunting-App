import { useMemo } from 'react';
import { useData } from './data/store';
import { cachedRegion, useRegion } from './geoState';
import { rutForLocation, type RutInfo } from './rut';

/**
 * Rut timing for a location: automatic from public breeding data for the state and region,
 * unless the hunter entered their own peak date in Account.
 */
export function useRut(lat: number | null, lon: number | null): { info: RutInfo | null; peak: string | null; manual: boolean } {
  const { settings } = useData();
  const region = useRegion(lat, lon);
  const info = useMemo(() => (lat != null && lon != null ? rutForLocation(lat, lon, region?.state ?? null) : null), [lat, lon, region?.state]);
  return { info, peak: settings.rutPeak ?? info?.peak ?? null, manual: !!settings.rutPeak };
}

/** Same as useRut, without a hook (uses a saved state lookup if there is one). */
export function rutPeakFor(lat: number, lon: number, manual: string | null): string {
  return manual ?? rutForLocation(lat, lon, cachedRegion(lat, lon)?.state ?? null).peak;
}
