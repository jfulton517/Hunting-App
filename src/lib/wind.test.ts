import { describe, expect, it } from 'vitest';
import type { Stand } from './data/types';
import { effectiveWinds, octantGap, windFit } from './wind';

const stand = (over: Partial<Stand>): Stand => ({
  id: 'x',
  name: 'S',
  place_id: null,
  lat: null,
  lon: null,
  winds: [],
  facing: null,
  kind: 'stand',
  notes: '',
  ...over,
});

describe('windFit', () => {
  it('is good when the wind blows from a direction the stand is set up for', () => {
    expect(windFit(stand({ facing: 'S', winds: ['SE', 'S', 'SW'] }), 180)).toBe('good'); // S
  });
  it('is ok when the wind quarters one octant off', () => {
    expect(windFit(stand({ winds: ['SE', 'S', 'SW'] }), 270)).toBe('ok'); // W, one off SW
  });
  it('is bad when the wind is wrong for an open stand', () => {
    expect(windFit(stand({ winds: ['SE', 'S', 'SW'] }), 0)).toBe('bad'); // N, 3 octants off
  });
  it('stays huntable (ok) for an enclosed blind even on a wrong wind', () => {
    expect(windFit(stand({ winds: ['SE', 'S', 'SW'], kind: 'blind' }), 0)).toBe('ok');
  });
  it('is unknown when the wind is calm or the facing is not set', () => {
    expect(windFit(stand({ winds: ['S'] }), null)).toBe('unknown');
    expect(windFit(stand({ winds: [], facing: null }), 180)).toBe('unknown');
  });
  it('derives the winds from the facing when none are saved', () => {
    expect(effectiveWinds(stand({ facing: 'N' }))).toEqual(['NW', 'N', 'NE']);
    expect(windFit(stand({ facing: 'N' }), 0)).toBe('good');
  });
});

describe('octantGap', () => {
  it('measures the short way around the compass', () => {
    expect(octantGap('N', 'N')).toBe(0);
    expect(octantGap('N', 'NE')).toBe(1);
    expect(octantGap('N', 'NW')).toBe(1);
    expect(octantGap('N', 'S')).toBe(4);
  });
});
