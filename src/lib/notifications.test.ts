import { describe, expect, it } from 'vitest';
import { toNotifications, unreadCount, type NotifItem } from './notifications';
import type { AlertRow } from './push';

const row = (over: Partial<AlertRow>): AlertRow => ({ kind: 'good_day', dedupe_key: 'k', send_at: new Date(1000).toISOString(), title: 'T', body: 'B', ...over });

describe('toNotifications', () => {
  it('maps rows to items, newest first, with an icon per kind', () => {
    const items = toNotifications([
      row({ kind: 'good_day', dedupe_key: 'g', send_at: new Date(5000).toISOString(), title: 'Good day' }),
      row({ kind: 'daylight_buck', dedupe_key: 'b', send_at: new Date(9000).toISOString(), title: 'Buck' }),
    ]);
    expect(items.map((i) => i.id)).toEqual(['b', 'g']); // 9000 before 5000
    expect(items[0].icon).toBe('🦌');
    expect(items[1].icon).toBe('📅');
  });

  it('de-duplicates by id, keeping extras ahead of rows', () => {
    const extra: NotifItem[] = [{ id: 'g', kind: 'rsvp', icon: '✅', title: 'Sarah is in', body: 'Thu', at: 8000 }];
    const items = toNotifications([row({ dedupe_key: 'g', send_at: new Date(5000).toISOString() })], extra);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('rsvp'); // the extra won over the row with the same id
  });
});

describe('unreadCount', () => {
  it('counts items not in the seen set', () => {
    const items = toNotifications([row({ dedupe_key: 'a' }), row({ dedupe_key: 'b' }), row({ dedupe_key: 'c' })]);
    expect(unreadCount(items, [])).toBe(3);
    expect(unreadCount(items, ['a', 'c'])).toBe(1);
    expect(unreadCount(items, ['a', 'b', 'c'])).toBe(0);
  });
});
