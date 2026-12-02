import { describe, expect, it } from 'vitest';
import { CLASS_SQL } from './publicLand';
import { areaLink, inTnBounds, unitsAt, type TwraCollection } from './twraLands';

const square = (x0: number, y0: number, x1: number, y1: number) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const fc = (features: { props: Record<string, string | number>; ring: number[][][] }[]): TwraCollection => ({
  type: 'FeatureCollection',
  features: features.map((f) => ({ type: 'Feature', properties: f.props, geometry: { type: 'Polygon', coordinates: f.ring } })),
});

// Real attributes from TWRA's HuntingAllowed layer
const haynes = { NAME: 'Haynes Bottom WMA', Label: 'Haynes Bottom WMA', MANAGEMENT: 'TWRA', ACRES: 972.7, REGION: 2, Other: 'WMA', Category: 'Hunting Allowed', WMALink: 'middle-tennessee-r2', WMALink2: 'wildlife-management-areas', ERegLink: 'haynes-bottom-wma' };

describe('TWRA hunting lands', () => {
  it('builds TWRA area links the way TWRA’s map does', () => {
    expect(areaLink(haynes)).toBe('https://www.tn.gov/content/tn/twra/wildlife-management-areas/middle-tennessee-r2/haynes-bottom-wma.html');
    expect(areaLink({ ...haynes, ERegLink: ' ' })).toBeNull();
    expect(areaLink({ ...haynes, ERegLink: '../evil' })).toBeNull();
  });

  it('reports what is at a spot, with no-hunting areas first', () => {
    const layers = {
      hunt: fc([{ props: haynes, ring: square(-87, 36, -86, 37) }]),
      safety: fc([{ props: { NAME: 'Check station', Label: 'Check station', Category: 'Safety Zone - NO HUNTING' }, ring: square(-86.6, 36.4, -86.4, 36.6) }]),
    };
    const inside = unitsAt(layers, 36.5, -86.5);
    expect(inside.map((u) => u.kind)).toEqual(['safety', 'hunt']);
    expect(inside[1].link).toContain('haynes-bottom-wma');
    expect(inside[1].acres).toBe(973);
    expect(unitsAt(layers, 36.2, -86.8).map((u) => u.kind)).toEqual(['hunt']);
    expect(unitsAt(layers, 35.0, -85.0)).toEqual([]);
  });

  it('marks quota-only areas', () => {
    const layers = { hunt: fc([{ props: { ...haynes, Category: 'Hunting Allowed: QUOTA ONLY' }, ring: square(-87, 36, -86, 37) }]) };
    expect(unitsAt(layers, 36.5, -86.5)[0].kind).toBe('quota');
  });

  it('Tennessee comes from TWRA, not PAD-US', () => {
    expect(inTnBounds(35.93, -86.18)).toBe(true);
    expect(inTnBounds(33.5, -86.8)).toBe(false);
    for (const sql of Object.values(CLASS_SQL)) expect(sql).toContain("State_Nm <> 'TN'");
  });
});
