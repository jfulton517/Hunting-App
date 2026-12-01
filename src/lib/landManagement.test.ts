import { describe, expect, it } from 'vitest';
import { dataNotes, sizeGuide, thisMonth, tipsFor, yearPlan } from './landManagement';

const owner = { role: 'owner' as const, acres: 120, habitat: ['hardwoods' as const, 'fields' as const] };

describe('land management coach', () => {
  it('puts nest predator trapping at the top for turkeys in late winter', () => {
    const t = thisMonth(owner, 'turkey', 2, 36.5);
    expect(t.map((x) => x.id)).toContain('nest-predators');
    expect(t.every((x) => x.species !== 'deer')).toBe(true);
  });

  it('suggests plots and the camera survey for deer in late summer', () => {
    const ids = thisMonth(owner, 'deer', 8, 36.5, 6).map((x) => x.id);
    expect(ids).toContain('cool-plots');
    expect(ids).toContain('camera-survey');
  });

  it('starts jobs earlier in the South', () => {
    const south = tipsFor(owner, 'deer', 7, 32).find((x) => x.id === 'cool-plots')!;
    const north = tipsFor(owner, 'deer', 7, 42).find((x) => x.id === 'cool-plots')!;
    expect(south.months).toContain(7);
    expect(north.months).not.toContain(7);
  });

  it('flags land changes on a lease', () => {
    const lease = tipsFor({ ...owner, role: 'lease' }, 'deer', 1, 36).find((x) => x.id === 'tsi')!;
    expect(lease.leaseNote).toMatch(/landowner/);
    expect(tipsFor(owner, 'deer', 1, 36).find((x) => x.id === 'tsi')!.leaseNote).toBeNull();
  });

  it('boosts bedding cover when the property lacks thick cover', () => {
    const top = thisMonth({ ...owner, habitat: ['hardwoods'] }, 'deer', 2, 36, 3).map((x) => x.id);
    expect(top).toContain('hinge-cut');
  });

  it('covers every season block', () => {
    const plan = yearPlan(owner, 'turkey', 36);
    expect(plan).toHaveLength(5);
    for (const b of plan) expect(b.tips.length).toBeGreaterThan(0);
  });

  it('sizes sanctuary and plots to the acres', () => {
    const g = sizeGuide(120, 'deer');
    expect(g[0]).toMatch(/12–24 acres/);
    expect(g.join(' ')).toMatch(/1\.2–6 acres/);
    expect(sizeGuide(null, 'deer')).toEqual([]);
  });

  it('uses the app’s own data', () => {
    const notes = dataNotes({ species: 'turkey', seenPerHour: null, sits: 0, roostsMarked: 0, standsWithoutLocation: 2, camerasCount: 1 });
    expect(notes.join(' ')).toMatch(/No roosts marked/);
    expect(notes.join(' ')).toMatch(/2 stands have no map location/);
  });
});
