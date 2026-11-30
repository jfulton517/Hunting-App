import { rutCalendar, stateName, type RutInfo } from '../lib/rut';

const fmt = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const CONF = { agency: 'state agency breeding data', published: 'published state rut summaries', estimate: 'rough estimate' } as const;

/** Pre-rut, seeking, peak, post-rut and second-rut dates for the hunter's area, with where they come from. */
export function RutCard({ info, peak, manual, now = Date.now(), compact = false }: { info: RutInfo | null; peak: string | null; manual: boolean; now?: number; compact?: boolean }) {
  if (!peak) return null;
  const cal = rutCalendar(peak, now);
  const current = cal.find((c) => now >= c.start && now <= c.end + 86400e3 - 1);
  if (compact) {
    const peakSeg = cal.find((c) => c.key === 'peak')!;
    return (
      <details className="rut-line">
        <summary className="small">
          🦌 <strong>{current ? current.name : now < cal[0].start ? `Pre-rut starts ${fmt(cal[0].start)}` : 'Late season'}</strong>
          <span className="muted"> · peak breeding {fmt(peakSeg.start)}–{fmt(peakSeg.end)}</span>
        </summary>
        <div className="rut-bar">
          {cal.map((c) => (
            <div key={c.key} className={`rut-seg ${c.key} ${current?.key === c.key ? 'now' : ''}`}>
              <span className="rut-name">{c.name}</span>
              <span className="rut-dates">
                {fmt(c.start)}–{fmt(c.end)}
              </span>
            </div>
          ))}
        </div>
      </details>
    );
  }
  const where = manual ? 'your own peak date' : info ? `${info.region}${info.state && !info.region.includes(stateName(info.state) ?? '###') ? `, ${info.state}` : ''}` : '';
  return (
    <section className={`card rut-card ${compact ? 'compact' : ''}`}>
      <h3>🦌 Rut timing{where ? `: ${where}` : ''}</h3>
      <div className="rut-bar">
        {cal.map((c) => (
          <div key={c.key} className={`rut-seg ${c.key} ${current?.key === c.key ? 'now' : ''}`}>
            <span className="rut-name">{c.name}</span>
            <span className="rut-dates">
              {fmt(c.start)}–{fmt(c.end)}
            </span>
          </div>
        ))}
      </div>
      {current ? <p className="small">Now: <strong>{current.name}</strong></p> : now < cal[0].start ? <p className="small">Pre-rut starts {fmt(cal[0].start)}.</p> : null}
      {!compact && info && !manual && (
        <p className="small muted">
          From {CONF[info.confidence]}: {info.url ? <a href={info.url} target="_blank" rel="noreferrer">{info.source}</a> : info.source}.{info.note ? ` ${info.note}` : ''} Individual does vary, so watch for rubs, scrapes and chasing on your cameras.
        </p>
      )}
    </section>
  );
}
