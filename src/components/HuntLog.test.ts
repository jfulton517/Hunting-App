import { describe, expect, it } from 'vitest';
import type { Hunt } from '../lib/data/types';
import { switchHuntSpecies } from './HuntLog';

const base: Hunt = { id: 'h', species: 'turkey', stand_id: null, target_deer_id: null, started_at: '2026-11-28T12:00:00Z', ended_at: '2026-11-28T15:00:00Z', events: [], notes: '', hunter: '', tally: { bucks: 1 }, outcome: 'tom' };

describe('switchHuntSpecies', () => {
  it('moves a hunt to deer and maps the result', () => {
    const d = switchHuntSpecies(base, 'deer');
    expect(d.species).toBe('deer');
    expect(d.outcome).toBe('buck');
    expect(d.tally).toEqual({ bucks: 1 });
  });
  it('round-trips and keeps misses', () => {
    expect(switchHuntSpecies(switchHuntSpecies(base, 'deer'), 'turkey')).toEqual(base);
    expect(switchHuntSpecies({ ...base, outcome: 'missed' }, 'deer').outcome).toBe('missed');
    expect(switchHuntSpecies(base, 'turkey')).toBe(base);
  });
});
