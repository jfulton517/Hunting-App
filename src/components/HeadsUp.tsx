import { useState } from 'react';
import type { DayForecast } from '../lib/forecast';
import type { Species } from '../lib/scoring';
import { huntability } from '../lib/scoring';
import { bestUpcomingDay } from '../lib/share';
import { formatDay } from '../lib/time';

/**
 * A heads-up when a strong hunting day is coming up this week. Your crew is told automatically
 * (push, the calendar feed, and the weekly email); this is just the in-app nudge. Shows nothing
 * when no day clears the bar.
 */
export function HeadsUp({
  days,
  tz,
  species,
  placeName,
  sharing,
  onOpenDay,
}: {
  days: DayForecast[];
  tz: string;
  species: Species;
  placeName: string;
  sharing: boolean;
  onOpenDay: (key: string) => void;
}) {
  const [dismissed, setDismissed] = useState('');
  const best = bestUpcomingDay(days);
  if (!best || best.key === dismissed) return null;

  const when = formatDay(best.midnight + 12 * 3600e3, tz, { weekday: 'long' });

  return (
    <div className="card heads-up">
      <button className="heads-up-close" aria-label="Dismiss" onClick={() => setDismissed(best.key)}>
        ×
      </button>
      <div className="heads-up-body">
        <span className="heads-up-icon">{species === 'turkey' ? '🦃' : '🦌'}</span>
        <div>
          <strong>{when} looks great</strong> at {placeName} — {huntability(best.score)}/10.
          <div className="muted">{sharing ? 'Your crew is being notified automatically.' : 'Turn on sharing in Account to notify your crew automatically.'}</div>
        </div>
      </div>
      <div className="heads-up-actions">
        <button className="btn small" onClick={() => onOpenDay(best.key)}>
          See the day
        </button>
      </div>
    </div>
  );
}
