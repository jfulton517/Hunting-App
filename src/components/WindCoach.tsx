import { useMemo, useState } from 'react';
import { useData } from '../lib/data/store';
import type { DayForecast } from '../lib/forecast';
import { distanceM } from '../lib/geo';
import { useRegion } from '../lib/geoState';
import { useLiveWind, type LiveWind } from '../lib/liveWind';
import { getDevicePosition } from '../lib/location';
import { stateLabel } from '../lib/regs';
import { scentAdvice, scentLaws, SCENT_TIPS, SCENT_TOPICS, type ScentTip } from '../lib/scentCoach';
import { HOUR, formatTime } from '../lib/time';
import { useHeading } from '../lib/useHeading';
import { compass, type HourWeather } from '../lib/weather';

const R = 92;
const pt = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
};
const sector = (center: number, half: number, r: number) => {
  const [x1, y1] = pt(center - half, r);
  const [x2, y2] = pt(center + half, r);
  return `M0,0 L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${half * 2 > 180 ? 1 : 0} 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z`;
};

/** Live wind vs. the way your phone is pointing: where your scent goes and which way to hunt. */
export function WindCoach({ day, wx, tz, place }: { day: DayForecast; wx: Map<number, HourWeather>; tz: string; place: { lat: number; lon: number; name: string } }) {
  const { rows, settings } = useData();
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [gpsErr, setGpsErr] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const { heading, status, start, stop } = useHeading();
  const loc = here ?? place;
  const region = useRegion(loc.lat, loc.lon);

  const now = Date.now();
  const hour = Math.floor(now / HOUR) * HOUR;
  const fh = wx.get(hour);
  const fallback: LiveWind | null = fh ? { fromDeg: fh.windDirDeg, mph: fh.windMph, gustMph: fh.gustMph, tempF: fh.tempF, at: now, source: 'forecast' } : null;
  const { wind, refresh } = useLiveWind(loc.lat, loc.lon, fallback);
  const w3 = wx.get(hour - 3 * HOUR);

  const stands = useMemo(
    () => rows.stands.filter((s) => s.lat == null || s.lon == null || distanceM(s.lat, s.lon, loc.lat, loc.lon) < 5000),
    [rows.stands, loc.lat, loc.lon],
  );
  const advice = useMemo(
    () =>
      wind
        ? scentAdvice({
            windFromDeg: wind.fromDeg,
            windMph: wind.mph,
            gustMph: wind.gustMph,
            windFromDeg3h: w3?.windDirDeg ?? null,
            t: now,
            sunrise: day.sun.sunrise,
            sunset: day.sun.sunset,
            heading,
            stands,
            here,
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wind, w3?.windDirDeg, day, heading, stands, here, Math.floor(now / (5 * 60_000))],
  );
  const lawState = region?.state ?? settings.stateCode;
  const laws = scentLaws(lawState, stateLabel(lawState));

  if (!wind || !advice) return <section className="card"><h3>🌬 Wind & scent</h3><p className="small muted">Wind isn't available yet. It needs the forecast or a signal.</p></section>;

  const rot = heading ?? 0;
  const near = advice.stands.filter((s) => s.bearing != null && s.stand.lat != null && here && distanceM(here.lat, here.lon, s.stand.lat!, s.stand.lon!) < 1500);

  return (
    <section className="card wind-coach">
      <div className="section-head">
        <h3>🌬 Wind & scent</h3>
        <button className="btn small ghost" onClick={refresh} title="Refresh wind">↻</button>
      </div>
      <p className="wind-headline">{advice.headline}</p>

      <div className="wind-dial-wrap">
        <svg className="wind-dial" viewBox="-110 -110 220 220" role="img" aria-label={`Wind from ${compass(wind.fromDeg)}, scent drifting ${compass(advice.scentToDeg)}`}>
          <g transform={`rotate(${-rot})`}>
            <circle r={R} className="dial-ring" />
            <path d={sector(wind.fromDeg, 70, R)} className="dial-safe" />
            <path d={sector(advice.scentToDeg, advice.coneHalf, R)} className="dial-scent" />
            {Array.from({ length: 36 }, (_, i) => {
              const [x1, y1] = pt(i * 10, R);
              const [x2, y2] = pt(i * 10, i % 9 === 0 ? R - 12 : R - 5);
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="dial-tick" />;
            })}
            {(['N', 'E', 'S', 'W'] as const).map((d, i) => {
              const [x, y] = pt(i * 90, R - 22);
              return (
                <text key={d} x={x} y={y} transform={`rotate(${rot} ${x} ${y})`} className={`dial-label ${d === 'N' ? 'north' : ''}`} textAnchor="middle" dominantBaseline="central">
                  {d}
                </text>
              );
            })}
            {(() => {
              const [x1, y1] = pt(wind.fromDeg, R - 8);
              const [x2, y2] = pt(advice.scentToDeg, 30);
              return <line x1={x1} y1={y1} x2={x2} y2={y2} className="dial-wind" markerEnd="url(#arrow)" />;
            })()}
            {near.map((s) => {
              const d = distanceM(here!.lat, here!.lon, s.stand.lat!, s.stand.lon!);
              const [x, y] = pt(s.bearing!, Math.min(R - 6, 14 + (d / 1500) * (R - 20)));
              return (
                <g key={s.stand.id}>
                  <circle cx={x} cy={y} r={5} className={s.ok ? 'dial-stand ok' : 'dial-stand bad'} />
                </g>
              );
            })}
          </g>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="dial-arrowhead" />
            </marker>
          </defs>
          <circle r={6} className="dial-you" />
          {heading != null && <path d="M0,-104 L-7,-92 L7,-92 Z" className="dial-phone" />}
        </svg>
        <div className="dial-legend small">
          <span><i className="sw safe" /> Deer can come from here</span>
          <span><i className="sw scent" /> Your scent</span>
          {near.length > 0 && <span><i className="sw standdot" /> Stands</span>}
        </div>
      </div>

      {advice.turn ? (
        <p className={`turn ${Math.abs(advice.turn.deg) <= 20 ? 'ok-text' : ''}`}>
          <strong>{advice.turn.text}</strong>
        </p>
      ) : (
        <p className="small">Top of the dial is north. Turn on the compass to line it up with your phone.</p>
      )}
      <div className="row wrap">
        {status !== 'on' && status !== 'waiting' ? (
          <button className="btn small primary" onClick={start} disabled={status === 'unsupported'}>
            🧭 {status === 'unsupported' ? 'No compass on this device' : status === 'denied' ? 'Compass blocked: allow motion access' : 'Use phone compass'}
          </button>
        ) : (
          <button className="btn small" onClick={stop}>
            {status === 'waiting' ? 'Hold the phone flat…' : `Compass on (${heading}°)`}
          </button>
        )}
        <button
          className="btn small"
          disabled={locating}
          onClick={async () => {
            setLocating(true);
            setGpsErr(null);
            try {
              setHere(await getDevicePosition());
            } catch (e) {
              setGpsErr((e as Error).message);
            } finally {
              setLocating(false);
            }
          }}
        >
          📍 {locating ? 'Locating…' : here ? 'Update my location' : 'Use my GPS location'}
        </button>
      </div>
      {gpsErr && <p className="small error">{gpsErr}</p>}
      <p className="small muted">
        {wind.source === 'live' ? `Live wind at ${here ? 'your location' : place.name}` : 'Forecast wind for this hour (no live reading)'}, {formatTime(wind.at, tz)}. Hold the phone flat and point it where you're looking.
      </p>

      <div className="wind-advice">
        <p>
          <strong>Hunt facing {compass(advice.faceDeg)}</strong> (into the wind) or crosswind ({compass((advice.faceDeg + 90) % 360)}/{compass((advice.faceDeg + 270) % 360)}). Deer coming from the {compass(advice.faceDeg)} can't smell you; a buck circling to your {compass(advice.scentToDeg)} side will.
        </p>
        <p className="small">🚶 {advice.approach}</p>
        <p className="small">🌡 {advice.thermalText}</p>
        {advice.tips.map((t) => (
          <p key={t} className="small warn-text">
            ⚠ {t}
          </p>
        ))}
      </div>

      {advice.stands.length > 0 && (
        <div className="wind-stands">
          <h4>Your stands on this wind</h4>
          {advice.stands.map((s) => (
            <div key={s.stand.id} className={`small wind-stand ${s.ok ? 'ok' : 'bad'}`}>
              {s.ok ? '✓' : '✗'} <strong>{s.stand.name}</strong>
              {s.distance && s.bearing != null ? ` · ${s.distance} ${compass(s.bearing)}` : ''} · {s.text}
            </div>
          ))}
        </div>
      )}

      <button className="collapse-head" onClick={() => setShowTips(!showTips)} aria-expanded={showTips}>
        <h4>Scent control: tips, tricks & laws</h4>
        <span className="muted">{showTips ? '▴' : '▾'}</span>
      </button>
      {showTips && (
        <div className="scent-tips">
          {(Object.keys(SCENT_TOPICS) as ScentTip['topic'][]).map((topic) => (
            <div key={topic}>
              <h5>{SCENT_TOPICS[topic]}</h5>
              <ul className="tips small">
                {SCENT_TIPS.filter((t) => t.topic === topic).map((t) => (
                  <li key={t.text}>{t.text}</li>
                ))}
              </ul>
            </div>
          ))}
          <h5>Laws{region?.state ? ` (${region.state})` : ''}</h5>
          <ul className="tips small">
            {laws.map((l) => (
              <li key={l.text}>
                {l.text}
                {l.source && (
                  <>
                    {' '}
                    <a href={l.source.url} target="_blank" rel="noreferrer">
                      {l.source.title}
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="small muted">Laws change every year. Confirm in your state's current hunting guide.</p>
        </div>
      )}
    </section>
  );
}
