import { useState } from 'react';
import type { DayForecast } from '../lib/forecast';
import type { Species } from '../lib/scoring';
import { huntability } from '../lib/scoring';
import { emailHuntInvite } from '../lib/calendar';
import { bestUpcomingDay, type Contact, goodUpcomingDays, headsUpText, shareForecast } from '../lib/share';
import { formatDay } from '../lib/time';

/**
 * A heads-up when a strong hunting day is coming up this week — with one tap to text a partner
 * (e.g. a spouse) in advance so they can plan around it. Shows nothing when no day clears the bar.
 */
export function HeadsUp({
  days,
  tz,
  species,
  placeName,
  contacts,
  onOpenDay,
}: {
  days: DayForecast[];
  tz: string;
  species: Species;
  placeName: string;
  contacts: Contact[];
  onOpenDay: (key: string) => void;
}) {
  const [dismissed, setDismissed] = useState('');
  const best = bestUpcomingDay(days);
  if (!best || best.key === dismissed) return null;

  const when = formatDay(best.midnight + 12 * 3600e3, tz, { weekday: 'long' });
  const who = contacts.length ? `Text ${contacts.map((c) => c.name).join(', ')}` : 'Text a heads-up';

  return (
    <div className="card heads-up">
      <button className="heads-up-close" aria-label="Dismiss" onClick={() => setDismissed(best.key)}>
        ×
      </button>
      <div className="heads-up-body">
        <span className="heads-up-icon">{species === 'turkey' ? '🦃' : '🦌'}</span>
        <div>
          <strong>{when} looks great</strong> at {placeName} — {huntability(best.score)}/10.
          <div className="muted">Give your crew a heads-up so they can plan to hunt.</div>
        </div>
      </div>
      <div className="heads-up-actions">
        <button className="btn small primary" onClick={() => void shareForecast(headsUpText(best, tz, species, placeName), contacts)}>
          📣 {who}
        </button>
        <button className="btn small" onClick={() => void emailHuntInvite(days, { species, placeName, tz }, contacts)}>
          📅 Email invite{goodUpcomingDays(days).length > 1 ? 's' : ''}
        </button>
        <button className="btn small" onClick={() => onOpenDay(best.key)}>
          See the day
        </button>
      </div>
    </div>
  );
}
