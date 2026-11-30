import { describe, expect, it } from 'vitest';
import { newInviteCode, occupiedStands, parseInvite } from './sharing';

describe('partner sharing', () => {
  it('makes readable invite codes and reads them back from links', () => {
    const c = newInviteCode();
    expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(parseInvite(` ${c.toLowerCase()} `)).toBe(c);
    expect(parseInvite(`https://example.com/Hunting-App/?join=${c}`)).toBe(c);
    expect(parseInvite('abc')).toBeNull();
  });
  it('knows which stands a partner is sitting in', () => {
    const now = Date.UTC(2026, 10, 30, 14);
    const occ = occupiedStands(
      [
        { stand_id: 'a', started_at: new Date(now - 3600e3).toISOString(), ended_at: null },
        { stand_id: 'b', started_at: new Date(now - 3600e3).toISOString(), ended_at: new Date(now).toISOString() },
        { stand_id: 'c', started_at: new Date(now - 30 * 3600e3).toISOString(), ended_at: null }, // forgot to end yesterday
      ],
      now,
    );
    expect([...occ.keys()]).toEqual(['a']);
  });
});
