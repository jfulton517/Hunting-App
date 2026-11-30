import { describe, expect, it } from 'vitest';
import type { Mark, Track } from './data/types';
import { destination } from './geo';
import { nextSteps, summarizeTrack } from './tracking';
import { HOUR, MINUTE } from './time';

const SHOT = Date.UTC(2026, 10, 30, 22, 0);
const track: Track = { id: 't1', place_id: null, name: 'Shot', species: 'deer', weapon: 'compound', shot_at: new Date(SHOT).toISOString(), evidence: 'lung', status: 'open', note: '' };
const mk = (id: string, kind: Mark['kind'], [lat, lon]: [number, number], min: number, bearing: number | null = null): Mark => ({ id, place_id: null, track_id: 't1', kind, lat, lon, bearing, detail: null, note: '', t: new Date(SHOT + min * MINUTE).toISOString() });

const me: [number, number] = [35.93, -86.18];
const hit = destination(me[0], me[1], 90, 22); // 24 yards east
const b1 = destination(hit[0], hit[1], 45, 30);
const b2 = destination(b1[0], b1[1], 45, 40);

describe('shot recovery', () => {
  it('measures the shot, the direction run and the blood trail', () => {
    const marks = [mk('a', 'shooter', me, 0), mk('b', 'hit', hit, 1, 45), mk('c', 'blood', b1, 50), mk('d', 'last_blood', b2, 60)];
    const s = summarizeTrack(track, marks, SHOT + 2 * HOUR);
    expect(s.shotYards).toBe(24);
    expect(s.ranText).toBe('NE');
    expect(s.trailYards).toBeCloseTo(77, -1);
    expect(s.fromHitYards).toBeCloseTo(77, -1);
    expect(s.waitLeftMin).toBe(0);
    const steps = nextSteps(track, s, SHOT + 2 * HOUR).join(' ');
    expect(steps).toMatch(/heading NE/);
    expect(steps).toMatch(/widening loops/);
  });

  it('says to wait based on the hit', () => {
    const liver = { ...track, evidence: 'liver' as const };
    const s = summarizeTrack(liver, [mk('a', 'shooter', me, 0), mk('b', 'hit', hit, 1)], SHOT + 30 * MINUTE);
    expect(s.waitLeftMin).toBe(210);
    const steps = nextSteps(liver, s, SHOT + 30 * MINUTE);
    expect(steps.join(' ')).toMatch(/3 h 30 min left/);
    expect(steps.join(' ')).toMatch(/direction it ran/);
  });

  it('asks for the first marks and finishes when recovered', () => {
    const s0 = summarizeTrack(track, [], SHOT);
    expect(nextSteps(track, s0, SHOT)[0]).toMatch(/where you shot from/);
    const s = summarizeTrack(track, [mk('a', 'hit', hit, 1), mk('z', 'recovered', b2, 70)], SHOT + 2 * HOUR);
    expect(nextSteps(track, s)[0]).toMatch(/Recovered/);
  });
});
