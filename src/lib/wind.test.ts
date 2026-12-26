import { describe, expect, it } from 'vitest';
import type { Stand } from './data/types';
import { allAroundAdvice, effectiveWinds, octantGap, standStructure, standWindAdvice, suggestFacing, windFit } from './wind';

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

describe('windFit grades each structure differently', () => {
  // winds SE/S/SW. W (270) quarters one octant off SW; N (0) is 3 octants off.
  const w = ['SE', 'S', 'SW'] as const;
  it('box blind is the most forgiving: a quartering wind is still good, a wrong wind only ok', () => {
    expect(windFit(stand({ winds: [...w], kind: 'blind', structure: 'box' }), 270)).toBe('good');
    expect(windFit(stand({ winds: [...w], kind: 'blind', structure: 'box' }), 0)).toBe('ok');
  });
  it('a ground/pop-up blind holds scent (never bad) but off winds are only ok', () => {
    expect(windFit(stand({ winds: [...w], kind: 'blind', structure: 'ground' }), 270)).toBe('ok');
    expect(windFit(stand({ winds: [...w], kind: 'blind', structure: 'ground' }), 0)).toBe('ok');
  });
  it('a tree stand / saddle tolerates a quartering wind but not a wrong one', () => {
    expect(windFit(stand({ winds: [...w], structure: 'tree' }), 270)).toBe('ok');
    expect(windFit(stand({ winds: [...w], structure: 'saddle' }), 270)).toBe('ok');
    expect(windFit(stand({ winds: [...w], structure: 'tree' }), 0)).toBe('bad');
  });
  it('an open sit is strictest: only a dead-on wind is good', () => {
    expect(windFit(stand({ winds: [...w], structure: 'open' }), 180)).toBe('good'); // S, dead on
    expect(windFit(stand({ winds: [...w], structure: 'open' }), 270)).toBe('bad'); // one off → bad
  });
  it('defaults an older stand from its coarse kind', () => {
    expect(standStructure({ kind: 'stand' })).toBe('tree');
    expect(standStructure({ kind: 'blind' })).toBe('ground');
    expect(standStructure({ kind: 'stand', structure: 'open' })).toBe('open');
  });
  it('gives structure-specific advice', () => {
    expect(standWindAdvice('tree', 'S', 'good', ['S'])).toMatch(/over deer/i);
    expect(standWindAdvice('box', 'S', 'ok', ['SW'])).toMatch(/windows/i);
    expect(standWindAdvice('open', 'N', 'bad', ['S'])).toMatch(/no cover/i);
  });
});

describe('360° setups', () => {
  it('a stand you can shoot any direction from is never wrong on wind', () => {
    // winds SE/S/SW, a N wind would be bad for a fixed stand — but not here
    expect(windFit(stand({ winds: ['SE', 'S', 'SW'], all_around: true }), 0)).toBe('good');
  });
  it('suggests facing into the wind so scent blows behind you', () => {
    expect(suggestFacing(0)).toBe('N'); // wind from N → face N
    expect(allAroundAdvice(0)).toMatch(/facing N/);
  });
  it('notes when the wind-right facing also looks toward the deer, and when it fights it', () => {
    expect(allAroundAdvice(0, 'N')).toMatch(/toward where deer come from/i);
    expect(allAroundAdvice(0, 'S')).toMatch(/deer usually come from S/i);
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
