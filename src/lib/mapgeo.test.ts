import { describe, expect, it } from 'vitest';
import { bearingDeg, destination, distanceM, wedge } from './geo';
import { scentCone } from './scentCoach';

describe('map geometry', () => {
  it('projects points along a bearing', () => {
    const [lat, lon] = destination(35.93, -86.18, 135, 200);
    expect(distanceM(35.93, -86.18, lat, lon)).toBeCloseTo(200, 0);
    expect(bearingDeg(35.93, -86.18, lat, lon)).toBeCloseTo(135, 0);
  });
  it('builds a scent wedge downwind', () => {
    const c = scentCone(315, 9, 12);
    expect(c.bearing).toBe(135);
    expect(c.half).toBe(25);
    const w = wedge(35.93, -86.18, c.bearing, c.half, c.meters);
    expect(w).toHaveLength(14);
    expect(scentCone(315, 2, 3).half).toBe(70);
  });
});

describe('range rings', () => {
  it('fits the weapon and max range', async () => {
    const { ringYards } = await import('./weapons');
    expect(ringYards('compound', 'deer', 30)).toEqual([20, 30]);
    expect(ringYards('compound', 'deer', 40)).toEqual([20, 30, 40]);
    expect(ringYards('longbow', 'deer', 18)).toEqual([10, 15, 18]);
    expect(ringYards('rifle', 'deer', 250)).toEqual([100, 200, 250]);
    expect(ringYards('shotgun', 'turkey', 999)).toEqual([20, 30, 40]);
  });
});

describe('offline topo tiles', () => {
  it('covers about a mile around the spot at zooms 12-16', async () => {
    const { tileXY, topoTilesAround } = await import('./offlineTiles');
    expect(tileXY(35.93, -86.18, 16)).toEqual([17079, 25750]);
    const urls = topoTilesAround(35.93, -86.18);
    expect(urls.length).toBeGreaterThan(20);
    expect(urls.length).toBeLessThan(120);
    expect(urls.every((u) => u.startsWith('https://basemap.nationalmap.gov/'))).toBe(true);
    expect(urls.some((u) => u.includes('/tile/16/25750/17079'))).toBe(true);
  });
});
