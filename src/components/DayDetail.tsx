import type { DayForecast, ScoreWindow } from '../lib/forecast';
import { explainDay } from '../lib/explain';
import { huntability, type Species } from '../lib/scoring';
import { formatDay, formatTime } from '../lib/time';
import { compass, describeWeatherCode, hpaToInHg, type HourWeather } from '../lib/weather';
import { standsFor, windAdvice, type Stand } from '../lib/wind';
import { HourList } from './HourList';
import { ConfidencePill, ScoreBadge, WindArrow, scoreColor } from './ui';

function WindowCard({ title, w, tz, dir, stands, species }: { title: string; w: ScoreWindow | null; tz: string; dir: number | null; stands: Stand[]; species: Species }) {
  if (!w) return null;
  const { good } = standsFor(stands, dir);
  return (
    <div className="window-card">
      <div className="window-title">{title}</div>
      <div className="window-time">
        {formatTime(w.start, tz)} – {formatTime(w.end, tz)}
      </div>
      <div className="window-score" style={{ color: scoreColor(w.score) }}>
        {huntability(w.score)}
      </div>
      {dir != null && (
        <div className="window-wind">
          <WindArrow deg={dir} size={14} /> wind from {compass(dir)}
        </div>
      )}
      {species === 'deer' && stands.length > 0 && dir != null && (
        <div className="window-stands">{good.length ? `✓ ${good.map((s) => s.name).join(', ')}` : 'No saved stand fits this wind'}</div>
      )}
    </div>
  );
}

export function DayDetail({ day, tz, species, wx, now, stands }: { day: DayForecast; tz: string; species: Species; wx: Map<number, HourWeather>; now: number; stands: Stand[] }) {
  const [legalStart, legalEnd] = day.legal;
  const s = day.summary;
  const code = s ? describeWeatherCode(s.weatherCode) : null;
  const primeDir = day.best && day.best === day.morning ? day.windDir.morning : day.windDir.evening;
  const majors = day.solunar.filter((p) => p.type === 'major');
  const minors = day.solunar.filter((p) => p.type === 'minor');

  return (
    <section className="day-detail">
      <div className="card day-head">
        <div>
          <h2>{day.leadDays === 0 ? 'Today' : day.leadDays === 1 ? 'Tomorrow' : formatDay(day.midnight + 12 * 3600e3, tz, { weekday: 'long' })}</h2>
          <div className="muted">{formatDay(day.midnight + 12 * 3600e3, tz, { weekday: 'long', month: 'long' })}</div>
          <div className="pills">
            <ConfidencePill c={day.confidence} />
            <span className="pill phase">{day.phase.name}</span>
          </div>
        </div>
        <ScoreBadge score={day.score} size="lg" estimated={day.estimated} />
      </div>

      <div className="windows">
        <WindowCard title="Best morning" w={day.morning} tz={tz} dir={day.windDir.morning} stands={stands} species={species} />
        <WindowCard title="Best evening" w={day.evening} tz={tz} dir={day.windDir.evening} stands={stands} species={species} />
      </div>

      {day.highlights.length > 0 && (
        <ul className="highlights">
          {day.highlights.map((h) => (
            <li key={h.text} className={h.effect}>
              {h.effect === 'good' ? '▲' : '▼'} {h.text}
            </li>
          ))}
        </ul>
      )}

      {(() => {
        const ex = explainDay(day, species);
        return (
          <div className="card day-why">
            <h3>Why this rating</h3>
            <p className="day-why-verdict">{ex.verdict}</p>
            <ul className="day-why-lessons">
              {ex.lessons.map((l, i) => (
                <li key={i} className={l.effect}>
                  <span className="day-why-mark" aria-hidden>
                    {l.effect === 'good' ? '▲' : l.effect === 'bad' ? '▼' : '•'}
                  </span>
                  {l.text}
                </li>
              ))}
            </ul>
          </div>
        );
      })()}

      <div className="card conditions">
        <dl className="cond-grid">
          {s ? (
            <>
              <dt>{code!.icon} Temp</dt>
              <dd>
                {Math.round(s.highF)}° / {Math.round(s.lowF)}°
                {day.tempAnomaly != null && Math.abs(day.tempAnomaly) >= 2 && (
                  <span className={day.tempAnomaly < 0 ? 'cold' : 'warm'}>
                    {' '}
                    {day.tempAnomaly > 0 ? '+' : ''}
                    {Math.round(day.tempAnomaly)}° vs normal
                  </span>
                )}
              </dd>
              <dt>💨 Wind</dt>
              <dd>up to {Math.round(s.maxWindMph)} mph</dd>
              <dt>📉 Pressure</dt>
              <dd>
                {s.pressureChangeHpa >= 0 ? '↑' : '↓'} {Math.abs(hpaToInHg(s.pressureChangeHpa)).toFixed(2)} inHg
              </dd>
              <dt>🌧 Rain</dt>
              <dd>
                {s.precipProbMax}%{s.precipIn >= 0.01 ? ` · ${s.precipIn.toFixed(2)}″` : ''}
              </dd>
            </>
          ) : (
            <>
              <dt>Weather</dt>
              <dd className="muted">Beyond the 16-day forecast{day.normal ? ` · typical ${Math.round(day.normal.highF)}°/${Math.round(day.normal.lowF)}°` : ''}</dd>
            </>
          )}
          <dt>🎯 Legal*</dt>
          <dd>
            {formatTime(legalStart, tz)} – {formatTime(legalEnd, tz)}
          </dd>
          <dt>{day.moon.emoji} Moon</dt>
          <dd>
            {day.moon.name} · {Math.round(day.moon.illumination * 100)}%
          </dd>
          <dt>⭐ Major</dt>
          <dd>{majors.map((p) => `${formatTime(p.start, tz)}–${formatTime(p.end, tz)}`).join(', ') || 'none'}</dd>
        </dl>
        <details className="more">
          <summary className="small muted">More: sun, moon times, minor periods{s ? ', conditions' : ''}</summary>
          <div className="small">
            ☀ {formatTime(day.sun.sunrise, tz)} – {formatTime(day.sun.sunset, tz)}
          </div>
          {day.moonEvents
            .filter((e) => e.type === 'rise' || e.type === 'set')
            .map((e) => (
              <div className="small muted" key={e.time}>
                Moon{e.type} {formatTime(e.time, tz)}
              </div>
            ))}
          <div className="small">Minor: {minors.map((p) => `${formatTime(p.start, tz)}–${formatTime(p.end, tz)}`).join(', ') || 'none'}</div>
          {s && <div className="small muted">{code!.label}{day.normal ? ` · normal ${Math.round(day.normal.highF)}°/${Math.round(day.normal.lowF)}°` : ''}</div>}
        </details>
      </div>

      <details className="card notes">
        <summary>
          <span className="setting-title">{day.phase.name}</span>
          <span className="setting-summary">{species === 'deer' && primeDir != null ? 'tactics & wind setup' : 'tactics'}</span>
        </summary>
        <p className="small">{day.phase.note}</p>
        {species === 'deer' && primeDir != null && <p className="small">{windAdvice(primeDir)}</p>}
        {species === 'turkey' && <p className="small muted">Roost birds the evening before, and set up 100–150 yards from the roost before first light, not under it.</p>}
      </details>

      <div className="card">
        <HourList hours={day.hours} wx={wx} tz={tz} now={now} legalStart={legalStart} legalEnd={legalEnd} />
      </div>
    </section>
  );
}
