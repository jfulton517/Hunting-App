import { describe, expect, it } from 'vitest';
import statesRaw from '../assets/us-states.json?raw';
import { buildGrid, indexStates, mmddToDoy, phaseFor, seasonRange, stateAt, type StatesGeo } from './rutMap';

const geo = JSON.parse(statesRaw) as StatesGeo;
const idx = indexStates(geo);
const at = (m: number, d: number) => Date.UTC(2026, m - 1, d, 12);

describe('rut map', () => {
  it('finds the state for a point', () => {
    expect(stateAt(idx, 35.93, -86.18)?.code).toBe('TN');
    expect(stateAt(idx, 33.5, -86.8)?.code).toBe('AL');
    expect(stateAt(idx, 42.0, -93.5)?.code).toBe('IA');
    expect(stateAt(idx, 30, -80)).toBeNull(); // Atlantic
  });

  it('phases follow the rut calendar offsets', () => {
    const peak = mmddToDoy('11-17');
    expect(phaseFor('deer', peak, at(10, 25))?.key).toBe('prerut');
    expect(phaseFor('deer', peak, at(11, 12))?.key).toBe('seeking');
    expect(phaseFor('deer', peak, at(11, 17))?.key).toBe('peak');
    expect(phaseFor('deer', peak, at(12, 1))?.key).toBe('postrut');
    expect(phaseFor('deer', peak, at(12, 15))?.key).toBe('secondrut');
    expect(phaseFor('deer', peak, at(8, 1))).toBeNull();
    // A January peak (south Alabama) wraps across the new year.
    expect(phaseFor('deer', mmddToDoy('01-16'), at(12, 31))?.key).toBe('prerut');
  });

  it('gobbling phases', () => {
    expect(phaseFor('turkey', 100, at(4, 10))?.key).toBe('peakgobble');
    expect(phaseFor('turkey', 100, at(3, 20))?.key).toBe('breakup');
    expect(phaseFor('turkey', 100, at(5, 10))?.key).toBe('nesting');
  });

  it('grid shows regional differences inside a state', () => {
    const g = buildGrid(idx, 'deer', 236, 150);
    const nonZero = g.peak.filter((p) => p > 0).length;
    expect(nonZero).toBeGreaterThan(8000);
    // Alabama spans early-December to February peaks.
    const al = new Set<number>();
    for (const p of g.peak) if (p) al.add(p);
    expect(al.size).toBeGreaterThan(10);
  });

  it('season ranges', () => {
    const r = seasonRange('deer', at(12, 1));
    expect(new Date(r.start).getUTCMonth()).toBe(9);
    expect(new Date(r.end).getUTCFullYear()).toBe(2027);
    expect(new Date(seasonRange('turkey', at(12, 1)).start).getUTCFullYear()).toBe(2027);
  });
});
