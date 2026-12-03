import { describe, expect, it } from 'vitest';
import type { SavedPlace } from './data/types';
import { deerForPlace, homeFor, standsForPlace } from './placeStands';

const brady: SavedPlace = { id: 'b', name: "Brady's", lat: 36.0, lon: -86.0, is_primary: true };
const percy: SavedPlace = { id: 'p', name: 'Percy Priest', lat: 36.1, lon: -86.5, is_primary: false };
const s = (id: string, place_id: string | null, lat: number | null = null, lon: number | null = null) => ({ id, place_id, lat, lon });

describe('stands by property', () => {
  const stands = [s('woods', 'b', 36.001, -86.001), s('ridge', 'p', 36.101, -86.501), s('old', null, 36.002, -86.0), s('nowhere', null)];
  it("shows only the property's own stands (and unfiled ones on it)", () => {
    expect(standsForPlace(stands, brady, brady).map((x) => x.id)).toEqual(['woods', 'old']);
    expect(standsForPlace(stands, percy, percy).map((x) => x.id)).toEqual(['ridge']);
  });
  it('an unsaved spot shows only unfiled stands', () => {
    expect(standsForPlace(stands, undefined, { lat: 36.0, lon: -86.0 }).map((x) => x.id)).toEqual(['old', 'nowhere']);
    expect(standsForPlace(stands, undefined, { lat: 40, lon: -90 }).map((x) => x.id)).toEqual(['nowhere']);
  });
  it('files old stands under the property they sit on', () => {
    expect(homeFor(s('a', null, 36.001, -86.0), [brady, percy])).toBe('b');
    expect(homeFor(s('a', null, 37, -86), [brady, percy])).toBeNull();
    expect(homeFor(s('a', null), [brady])).toBe('b');
    expect(homeFor(s('a', null), [brady, percy])).toBeNull();
    expect(homeFor(s('a', 'p', 36.0, -86.0), [brady, percy])).toBeNull();
  });
});

describe('deer by property', () => {
  it('a deer belongs where its photos were taken', () => {
    const deer = [{ id: '4x4' }, { id: 'eight' }, { id: 'hand' }];
    const sightings = [
      { deer_id: '4x4', camera_id: 'bradyCam' },
      { deer_id: 'eight', camera_id: 'percyCam' },
      { deer_id: null, camera_id: 'percyCam' },
    ];
    expect(deerForPlace(deer, sightings, new Set(['percyCam'])).map((d) => d.id)).toEqual(['eight', 'hand']);
    expect(deerForPlace(deer, sightings, new Set(['bradyCam'])).map((d) => d.id)).toEqual(['4x4', 'hand']);
  });
});
