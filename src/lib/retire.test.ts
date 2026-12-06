import { describe, expect, it } from 'vitest';
import type { Deer } from './data/types';
import { plainDescription, reactivateDeer, retireDeer, retireNote } from './retire';

const buck: Deer = { id: 'b', name: '4x4', sex: 'buck', description: 'Tall G2s', points: 8, age_class: 'mature', is_target: true, status: 'active', reference_sighting_id: null };

describe('retiring a deer', () => {
  it('marks a deer taken by the neighbors and drops him from targets', () => {
    const d = retireDeer(buck, 'other', { who: 'the neighbors', date: '2026-12-06' });
    expect(d.status).toBe('harvested');
    expect(d.is_target).toBe(false);
    expect(retireNote(d)).toBe('Taken by the neighbors Dec 6, 2026.');
    expect(plainDescription(d)).toBe('Tall G2s');
  });

  it('just removes the target star', () => {
    const d = retireDeer(buck, 'untarget', { date: '2026-12-06' });
    expect(d).toMatchObject({ is_target: false, status: 'active', description: 'Tall G2s' });
  });

  it('handles my own harvest and gone, and can be undone', () => {
    expect(retireDeer(buck, 'mine', { date: '2026-11-20' }).status).toBe('harvested');
    const gone = retireDeer(buck, 'gone', { date: '2026-11-20' });
    expect(gone.status).toBe('gone');
    const back = reactivateDeer(gone);
    expect(back).toMatchObject({ status: 'active', description: 'Tall G2s' });
    expect(retireNote(back)).toBeNull();
  });

  it('replaces an old note instead of stacking them', () => {
    const d = retireDeer(retireDeer(buck, 'gone', { date: '2026-11-01' }), 'other', { who: 'Bob', date: '2026-12-06' });
    expect(d.description).toBe('Taken by Bob Dec 6, 2026.\nTall G2s');
  });
});
