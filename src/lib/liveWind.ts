// Current wind at a location (Open-Meteo "current" conditions, updated every 15 minutes),
// refreshed every 10 minutes while the screen is open. Falls back to the hourly forecast offline.
import { useEffect, useState } from 'react';

export interface LiveWind {
  fromDeg: number;
  mph: number;
  gustMph: number;
  tempF: number | null;
  at: number;
  source: 'live' | 'forecast';
}

export async function fetchLiveWind(lat: number, lon: number, signal?: AbortSignal): Promise<LiveWind> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    '&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=auto';
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Wind unavailable (${res.status})`);
  const j = (await res.json()) as { current?: { time: string; wind_speed_10m: number; wind_direction_10m: number; wind_gusts_10m: number; temperature_2m: number } };
  if (!j.current) throw new Error('Wind unavailable');
  return { fromDeg: j.current.wind_direction_10m, mph: j.current.wind_speed_10m, gustMph: j.current.wind_gusts_10m, tempF: j.current.temperature_2m, at: Date.now(), source: 'live' };
}

export function useLiveWind(lat: number | null, lon: number | null, fallback: LiveWind | null): { wind: LiveWind | null; refresh: () => void } {
  const [wind, setWind] = useState<LiveWind | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (lat == null || lon == null) return;
    const ctrl = new AbortController();
    const load = () =>
      fetchLiveWind(lat, lon, ctrl.signal)
        .then(setWind)
        .catch(() => {});
    load();
    const id = setInterval(load, 10 * 60 * 1000);
    return () => {
      ctrl.abort();
      clearInterval(id);
    };
  }, [lat, lon, tick]);
  // Live reading older than 30 minutes is stale; use the forecast hour instead.
  const fresh = wind && Date.now() - wind.at < 30 * 60 * 1000 ? wind : null;
  return { wind: fresh ?? fallback, refresh: () => setTick((t) => t + 1) };
}
