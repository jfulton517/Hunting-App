import { describe, expect, it } from 'vitest';
import { gearList } from './gear';

describe('gear checklist', () => {
  it('fits the weapon, species and day', () => {
    const bow = gearList({ weapon: 'compound', species: 'deer', methods: ['rattle'], gunSeason: true, standKind: 'stand', cold: true }).map((g) => g.text).join(' | ');
    expect(bow).toMatch(/release/);
    expect(bow).toMatch(/Blaze orange/);
    expect(bow).toMatch(/harness/);
    expect(bow).toMatch(/rattling/);
    expect(bow).toMatch(/hand warmers/);
    const ml = gearList({ weapon: 'muzzleloader', species: 'deer', methods: [], gunSeason: false, standKind: 'blind', cold: false }).map((g) => g.text).join(' | ');
    expect(ml).toMatch(/Speed loaders/);
    expect(ml).toMatch(/Blaze orange/);
    expect(ml).not.toMatch(/harness/);
    const tk = gearList({ weapon: 'shotgun', species: 'turkey', methods: ['box', 'decoy'], gunSeason: false, standKind: null, cold: false }).map((g) => g.text).join(' | ');
    expect(tk).toMatch(/patterned turkey loads/);
    expect(tk).toMatch(/box call/);
    expect(tk).toMatch(/Decoys/);
    expect(tk).not.toMatch(/Blaze orange hat/);
  });
});
