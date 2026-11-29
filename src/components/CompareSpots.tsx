import { useEffect, useMemo, useState } from 'react';
import { rateArea } from '../lib/area';
import { compareDays, summarizePlaces, type PlaceForecast } from '../lib/compare';
import { useData } from '../lib/data/store';
import { newId, type SavedPlace } from '../lib/data/types';
import { buildForecast } from '../lib/forecast';
import type { Place } from '../lib/location';
import { cachedForecast, cachedNormals, forecastFor, normalsFor } from '../lib/placeWeather';
import { prefsFromSettings } from '../lib/prefs';
import { lookupRegion } from '../lib/geoState';
import { rutPeakFor } from '../lib/useRut';
import { huntability, type Species } from '../lib/scoring';
import { formatDay, formatTime } from '../lib/time';
import type { Normals, WeatherForecast } from '../lib/weather';
import { AreaEditor } from './AreaEditor';
import { LocationPicker } from './LocationPicker';
import { scoreColor } from './ui';

const DAYS = 10;

/** Forecast for every saved hunting place side by side, to pick where to hunt each day. */
export function CompareSpots({ species, onOpen }: { species: Species; onOpen: (place: Place, dayKey: string) => void }) {
  const { rows, settings, save } = useData();
  const places = rows.places;
  const [data, setData] = useState<Record<string, { weather: WeatherForecast | null; normals: Normals | null; error?: string }>>(() =>
    Object.fromEntries(places.map((p) => [p.id, { weather: cachedForecast(p), normals: cachedNormals(p) }])),
  );
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [tick, setTick] = useState(0);
  const [areaFor, setAreaFor] = useState<string | null>(null);
  const sig = places.map((p) => `${p.id}:${p.lat}:${p.lon}`).join('|');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all(
      places.map(async (p) => {
        await lookupRegion(p.lat, p.lon).catch(() => null);
        const [weather, normals] = await Promise.all([
          forecastFor(p, { force: tick > 0 }).catch((e: Error) => {
            const saved = cachedForecast(p);
            if (!saved) throw e;
            return saved;
          }),
          normalsFor(p).catch(() => null),
        ]);
        return [p.id, { weather, normals }] as const;
      }).map((pr, i) => pr.catch((e: Error) => [places[i].id, { weather: cachedForecast(places[i]), normals: null, error: e.message }] as const)),
    ).then((entries) => {
      if (cancelled) return;
      setData(Object.fromEntries(entries));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, tick]);

  const forecasts: PlaceForecast[] = useMemo(
    () =>
      places.map((p) => {
        const d = data[p.id];
        const f = buildForecast({
          lat: p.lat,
          lon: p.lon,
          species,
          weather: d?.weather ?? null,
          normals: d?.normals ?? null,
          days: DAYS,
          rutPeak: rutPeakFor(p.lat, p.lon, settings.rutPeak),
          gobblePeak: settings.gobblePeak,
          prefs: prefsFromSettings(settings, p.land),
        });
        return { id: p.id, name: p.name, days: f.days, areaFactor: rateArea(p.area, species)?.factor ?? null };
      }),
    [places, data, species, settings],
  );
  const tz = Object.values(data).find((d) => d.weather)?.weather?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const days = useMemo(() => compareDays(forecasts, DAYS), [forecasts]);
  const summary = useMemo(() => summarizePlaces(forecasts, days), [forecasts, days]);
  const byId = new Map(places.map((p) => [p.id, p]));
  const ratings = new Map(places.map((p) => [p.id, rateArea(p.area, species)]));
  const anyArea = [...ratings.values()].some(Boolean);
  const editing = areaFor ? byId.get(areaFor) : null;

  const addPlace = async (pl: Place) => {
    const sp: SavedPlace = { id: newId(), name: pl.name, lat: pl.lat, lon: pl.lon, is_primary: places.length === 0, land: null };
    await save('places', sp);
    setAdding(false);
  };

  if (editing) return <AreaEditor place={editing} onClose={() => setAreaFor(null)} />;

  if (adding || places.length === 0)
    return (
      <div>
        <div className="intro">
          <h2>Add a hunting spot</h2>
          <p className="small">Search by town or ZIP code, or use your current location. Add each spot you hunt (your farm, a lease, a public area) to compare their forecasts.</p>
        </div>
        <LocationPicker onPick={addPlace} onCancel={places.length ? () => setAdding(false) : undefined} />
      </div>
    );

  return (
    <section className="compare">
      <div className="section-head">
        <h2>Compare spots</h2>
        <div className="row">
          <button className="btn small ghost" onClick={() => setTick((t) => t + 1)} disabled={loading}>
            {loading ? 'Updating…' : '↻ Refresh'}
          </button>
          <button className="btn small primary" onClick={() => setAdding(true)}>
            + Add spot
          </button>
        </div>
      </div>

      {places.length < 2 ? (
        <p className="small muted">Add at least one more spot (another farm, a lease, or public land by town or ZIP) to compare forecasts.</p>
      ) : (
        <div className="card compare-summary">
          {summary[0] && summary[0].wins > 0 ? (
            <p>
              <strong>{summary[0].name}</strong> looks best over the next {DAYS} days. It's the top spot on {summary[0].wins} day{summary[0].wins === 1 ? '' : 's'}.
            </p>
          ) : (
            <p>Your spots are forecast about the same over the next {DAYS} days. Pick by stands, food, and pressure.</p>
          )}
          <p className="small muted">
            Scores include weather, wind, moon, rut timing, and hunting pressure (public land gets more on weekends during gun season)
            {anyArea ? ", adjusted by each spot's area harvest data" : ''}. Tap a score to open that spot and day.
          </p>
          {!anyArea && <p className="small muted">Tip: add each spot's county harvest data (deer taken, bucks vs. does, trend) with “Area data” below to factor in how many deer the area holds.</p>}
        </div>
      )}

      <div className="spot-chips">
        {places.map((p) => (
          <div key={p.id} className="spot-chip">
            <strong>{p.name}</strong>
            <div className="seg mini">
              {(['private', 'public'] as const).map((l) => (
                <button key={l} className={(p.land ?? (settings.publicLand ? 'public' : 'private')) === l ? 'active' : ''} onClick={() => save('places', { ...p, land: l })}>
                  {l === 'private' ? 'Private' : 'Public'}
                </button>
              ))}
            </div>
            <button className="btn small ghost" onClick={() => setAreaFor(p.id)}>
              {ratings.get(p.id) ? `Area ${ratings.get(p.id)!.rating.toFixed(1)}/10` : p.area ? 'Area data' : '+ Area data'}
            </button>
            {data[p.id]?.error && !data[p.id]?.weather && <span className="small warn-text">No forecast yet ({data[p.id]!.error})</span>}
          </div>
        ))}
      </div>

      <div className="compare-scroll">
        <table className="compare-table">
          <thead>
            <tr>
              <th>Day</th>
              {places.map((p) => (
                <th key={p.id}>
                  {p.name}
                  {ratings.get(p.id) && (
                    <span className="area-tag" title={ratings.get(p.id)!.reasons.join('\n')}>
                      Area {ratings.get(p.id)!.factor >= 1 ? '+' : ''}
                      {Math.round((ratings.get(p.id)!.factor - 1) * 100)}%
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.key}>
                <td className="day-col">{formatDay(d.midnight + 12 * 3600e3, tz)}</td>
                {places.map((p) => {
                  const c = d.cells.find((x) => x.placeId === p.id);
                  if (!c) return <td key={p.id}>–</td>;
                  const best = d.bestPlaceId === p.id;
                  return (
                    <td key={p.id} className={best ? 'best' : ''}>
                      <button className="cell-btn" onClick={() => onOpen({ lat: p.lat, lon: p.lon, name: p.name, source: 'search' }, d.key)}>
                        <span className="cell-score" style={{ color: scoreColor(c.score) }}>
                          {huntability(c.score)}
                          {best && ' ★'}
                        </span>
                        {c.best && (
                          <span className="cell-time">
                            {formatTime(c.best.start, tz)}
                            {c.estimated ? ' (est.)' : ''}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {byId.size > 0 && (
        <p className="small muted">
          ★ = clearly the better spot that day. Days 1–10 use each spot's own hourly weather forecast.
          {anyArea ? ' Area % = how much public harvest data (deer numbers, buck size, trend, disease) raises or lowers that spot.' : ''}
        </p>
      )}
    </section>
  );
}
