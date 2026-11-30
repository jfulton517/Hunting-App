import { useMemo, useState } from 'react';
import { useData } from '../lib/data/store';
import type { HuntSummary } from '../lib/huntStats';
import { buildRecap, recapText, seasonsWithData, tallyText } from '../lib/recap';

/** This season at a glance: sits, sightings, best stands and times, forecast vs. results, cams and shots. */
export function SeasonRecap({ summary, tz }: { summary: HuntSummary | null; tz: string }) {
  const { rows, settings } = useData();
  const seasons = useMemo(() => seasonsWithData(rows.hunts, settings.species), [rows.hunts, settings.species]);
  const [id, setId] = useState(seasons[0]?.id);
  const season = seasons.find((s) => s.id === id) ?? seasons[0];
  const tzOffsetMin = useMemo(() => {
    const d = new Date();
    const local = new Date(d.toLocaleString('en-US', { timeZone: tz }));
    const utc = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }));
    return Math.round((local.getTime() - utc.getTime()) / 60000);
  }, [tz]);
  const r = useMemo(
    () => (season ? buildRecap({ season, hunts: rows.hunts, stands: rows.stands, results: summary?.results, sightings: rows.sightings, deer: rows.deer, tracks: rows.tracks, marks: rows.marks, matureAge: settings.matureAge, tzOffsetMin }) : null),
    [season, rows, summary, settings.matureAge, tzOffsetMin],
  );
  const [copied, setCopied] = useState(false);
  if (!r) return null;
  const deer = r.season.species === 'deer';
  const bestTod = [...r.timeOfDay].sort((a, b) => b.perHour - a.perHour)[0];
  const maxTod = Math.max(0.01, ...r.timeOfDay.map((x) => x.perHour));
  const share = async () => {
    const text = recapText(r);
    if (typeof navigator.share === 'function') await navigator.share({ title: 'My season recap', text }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(text).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section className="card recap">
      <div className="section-head">
        <h3>Season recap</h3>
        {seasons.length > 1 && (
          <select className="input recap-season" value={season!.id} onChange={(e) => setId(e.target.value)}>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {seasons.length <= 1 && <p className="small muted">{r.season.label}</p>}

      {r.sits === 0 ? (
        <p className="small muted">No finished hunts logged this season yet. Start a hunt in the Plan tab and end it when you walk out; your season builds up here.</p>
      ) : (
        <>
          <div className="recap-tiles">
            <div>
              <strong>{r.sits}</strong>
              <span>sits</span>
            </div>
            <div>
              <strong>{Math.round(r.hours)}</strong>
              <span>hours</span>
            </div>
            <div>
              <strong>{r.seen}</strong>
              <span>{deer ? 'deer seen' : 'turkeys seen'}</span>
            </div>
            <div>
              <strong>{r.perHour.toFixed(1)}</strong>
              <span>per hour</span>
            </div>
          </div>
          <p className="small">
            {tallyText(r)}
            {r.harvests ? ` · 🎉 ${r.harvests} harvest${r.harvests === 1 ? '' : 's'}` : ''}
            {r.misses ? ` · ${r.misses} miss${r.misses === 1 ? '' : 'es'}` : ''}
          </p>

          <h4>Stands</h4>
          <table className="recap-table small">
            <thead>
              <tr>
                <th>Stand</th>
                <th>Sits</th>
                <th>Seen/hr</th>
                <th>{deer ? 'Bucks' : 'Seen'}</th>
              </tr>
            </thead>
            <tbody>
              {r.stands.map((s, i) => (
                <tr key={s.standId ?? 'none'}>
                  <td>
                    {i === 0 && s.sits >= 2 ? '🏆 ' : ''}
                    {s.name}
                    {s.harvests ? ' 🎉' : ''}
                  </td>
                  <td>{s.sits}</td>
                  <td>{s.perHour.toFixed(1)}</td>
                  <td>{deer ? s.bucks : s.seen}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {r.timeOfDay.length > 1 && (
            <>
              <h4>Time of day</h4>
              {r.timeOfDay.map((x) => (
                <div key={x.label} className="recap-bar small">
                  <span>{x.label}</span>
                  <span className="bar">
                    <i style={{ width: `${(x.perHour / maxTod) * 100}%` }} className={x === bestTod ? 'best' : ''} />
                  </span>
                  <span>
                    {x.perHour.toFixed(1)}/hr · {x.sits} sits
                  </span>
                </div>
              ))}
            </>
          )}

          {r.bestWeek && (
            <p className="small">
              📅 Best week: {new Date(r.bestWeek.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} ({r.bestWeek.perHour.toFixed(1)}/hr over {r.bestWeek.sits} sits)
            </p>
          )}

          {r.forecast && r.forecast.high.sits > 0 && r.forecast.low.sits > 0 && (
            <p className="small">
              📈 Forecast check: on Huntability 7+ sits you saw {r.forecast.high.perHour.toFixed(1)}/hr, vs. {r.forecast.low.perHour.toFixed(1)}/hr on lower days
              {r.forecast.high.perHour > r.forecast.low.perHour * 1.15 ? '. The forecast is picking your better days.' : r.forecast.high.perHour < r.forecast.low.perHour ? '. Your property bucked the forecast this year; trust your own log too.' : '.'}
            </p>
          )}
        </>
      )}

      {(r.cams.photos > 0 || r.shots.total > 0) && (
        <>
          <h4>Cameras & shots</h4>
          {r.cams.photos > 0 && (
            <p className="small">
              📷 {r.cams.photos} photos ({r.cams.visits} visits)
              {deer ? ` · ${r.cams.matureDaylight} mature-buck daylight visits` : ''}
              {r.cams.topBuck ? ` · most seen: ${r.cams.topBuck.name} (${r.cams.topBuck.visits})` : ''}
            </p>
          )}
          {r.shots.total > 0 && (
            <p className="small">
              🩸 {r.shots.total} shot{r.shots.total === 1 ? '' : 's'} tracked: {r.shots.recovered} recovered{r.shots.lost ? `, ${r.shots.lost} not found` : ''}
              {r.shots.avgTrailYards ? ` · average trail ${r.shots.avgTrailYards} yd` : ''}
            </p>
          )}
        </>
      )}

      {r.sits > 0 && (
        <button className="btn small" onClick={share}>
          {copied ? 'Copied ✓' : '📤 Share recap'}
        </button>
      )}
    </section>
  );
}
