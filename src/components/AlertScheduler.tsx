import { useEffect, useMemo } from 'react';
import { daylightBuckAlerts, goodDayAlerts, nightBeforeAlerts } from '../lib/alerts';
import { sunDay } from '../lib/astro';
import { useData } from '../lib/data/store';
import type { DayForecast } from '../lib/forecast';
import type { Place } from '../lib/location';
import { queueAlerts, replaceGoodDayAlerts, replaceNightAlerts } from '../lib/push';
import type { ForecastPrefs, Species } from '../lib/scoring';
import { load, save } from '../lib/storage';
import { useOnline } from '../lib/useOnline';
import type { HourWeather } from '../lib/weather';
import { useTopSits } from './TopSits';

/**
 * Keeps the account's push alerts up to date while the app is open: the next few nights'
 * "best sit tomorrow" alerts (refreshed with each new forecast) and daylight mature-buck visits.
 * Renders nothing.
 */
export function AlertScheduler(props: { species: Species; days: DayForecast[]; wx: Map<number, HourWeather>; tz: string; place: Place; prefs: ForecastPrefs; hasWeather: boolean }) {
  const { auth, settings, rows } = useData();
  const online = useOnline();
  const active = auth === 'signed-in' && online;
  const { result } = useTopSits(props.species, props.days, props.wx, props.tz, props.place, props.prefs, 60, 4);

  const night = useMemo(
    () => (settings.alertNightBefore && props.hasWeather ? nightBeforeAlerts(result.sits, props.days, props.tz, settings.alertTime, Date.now()) : []),
    [settings.alertNightBefore, settings.alertTime, props.hasWeather, result.sits, props.days, props.tz],
  );
  useEffect(() => {
    if (!active || !props.hasWeather) return;
    const sig = JSON.stringify([settings.alertNightBefore, night.map((a) => [a.dedupe_key, a.send_at, a.title, a.body])]);
    if (load<string | null>('alerts:night', null) === sig) return;
    replaceNightAlerts(night)
      .then(() => save('alerts:night', sig))
      .catch(() => {});
  }, [active, night, settings.alertNightBefore, props.hasWeather]);

  const good = useMemo(
    () => (settings.alertGoodDay && props.hasWeather ? goodDayAlerts(props.days, props.tz, props.species, props.place.name || 'your spot', settings.alertTime, Date.now()) : []),
    [settings.alertGoodDay, settings.alertTime, props.hasWeather, props.days, props.tz, props.species, props.place.name],
  );
  useEffect(() => {
    if (!active || !props.hasWeather) return;
    const sig = JSON.stringify([settings.alertGoodDay, good.map((a) => [a.dedupe_key, a.send_at, a.title, a.body])]);
    if (load<string | null>('alerts:goodday', null) === sig) return;
    replaceGoodDayAlerts(good)
      .then(() => save('alerts:goodday', sig))
      .catch(() => {});
  }, [active, good, settings.alertGoodDay, props.hasWeather]);

  const bucks = useMemo(() => {
    if (!settings.alertDaylightBuck) return [];
    const { lat, lon } = props.place;
    return daylightBuckAlerts({
      sightings: rows.sightings,
      deer: rows.deer,
      cameras: rows.cameras,
      stands: rows.stands,
      matureAge: settings.matureAge,
      now: Date.now(),
      isDaylight: (t) => {
        const s = sunDay(t, lat, lon);
        return t >= s.sunrise - 30 * 60_000 && t <= s.sunset + 30 * 60_000;
      },
    });
  }, [settings.alertDaylightBuck, settings.matureAge, rows.sightings, rows.deer, rows.cameras, rows.stands, props.place]);
  useEffect(() => {
    if (!active || !bucks.length) return;
    const sent = new Set(load<string[]>('alerts:bucks', []));
    const fresh = bucks.filter((a) => !sent.has(a.dedupe_key));
    if (!fresh.length) return;
    queueAlerts(fresh)
      .then(() => save('alerts:bucks', [...sent, ...fresh.map((a) => a.dedupe_key)].slice(-200)))
      .catch(() => {});
  }, [active, bucks]);

  return null;
}
