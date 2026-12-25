// In-app notifications feed: the same things the push alerts cover (a good day coming up, a mature
// buck in daylight) plus partner RSVPs, gathered into one reviewable list with unread tracking —
// so you can catch up in the app even if you missed or turned off the push.
import type { AlertRow } from './push';

export type NotifKind = AlertRow['kind'] | 'rsvp';

export interface NotifItem {
  id: string;
  kind: NotifKind;
  icon: string;
  title: string;
  body: string;
  /** Milliseconds: when it happened (a sighting) or when it's for (an upcoming day). */
  at: number;
}

const ICON: Record<string, string> = {
  good_day: '📅',
  night_before: '🎯',
  daylight_buck: '🦌',
  rsvp: '✅',
};

/** Turn scheduled alert rows (and any extra items) into a sorted, de-duplicated notification feed. */
export function toNotifications(rows: AlertRow[], extra: NotifItem[] = []): NotifItem[] {
  const fromRows = rows.map((r) => ({
    id: r.dedupe_key,
    kind: r.kind,
    icon: ICON[r.kind] ?? '•',
    title: r.title,
    body: r.body,
    at: Date.parse(r.send_at) || 0,
  }));
  const seen = new Set<string>();
  return [...extra, ...fromRows]
    .filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
    .sort((a, b) => b.at - a.at);
}

/** How many items haven't been seen yet. */
export function unreadCount(items: NotifItem[], seen: Iterable<string>): number {
  const s = new Set(seen);
  return items.reduce((n, i) => n + (s.has(i.id) ? 0 : 1), 0);
}
