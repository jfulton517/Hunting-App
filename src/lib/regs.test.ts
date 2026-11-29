import { describe, expect, it } from 'vitest';
import { seasonOpen, stateSettings, suggestState } from './regs';

describe('Tennessee seasons', () => {
  it('knows when bow season is open', () => {
    expect(seasonOpen('TN', 'deer', 'compound', '2026-10-15')!.open).toBe(true);
    expect(seasonOpen('TN', 'deer', 'compound', '2026-10-31')!.open).toBe(false); // youth weekend
    expect(seasonOpen('TN', 'deer', 'compound', '2026-11-29')!.segment!.name).toMatch(/Gun/);
    expect(seasonOpen('TN', 'deer', 'rifle', '2026-11-10')!.open).toBe(false);
    expect(seasonOpen('TN', 'deer', 'compound', '2027-01-20')!.open).toBe(false);
  });
  it('handles spring turkey', () => {
    const s = seasonOpen('TN', 'turkey', 'compound', '2027-03-01')!;
    expect(s.open).toBe(false);
    expect(s.next!.start).toBe('2027-04-03');
    expect(seasonOpen('TN', 'turkey', 'compound', '2027-04-20')!.open).toBe(true);
  });
  it('knows which weapons each season allows', () => {
    expect(seasonOpen('TN', 'deer', 'longbow', '2026-10-15')!.open).toBe(true);
    expect(seasonOpen('TN', 'deer', 'muzzleloader', '2026-10-15')!.open).toBe(false);
    expect(seasonOpen('TN', 'deer', 'muzzleloader', '2026-11-10')!.open).toBe(true);
    expect(seasonOpen('TN', 'deer', 'shotgun', '2026-11-10')!.open).toBe(false);
    expect(seasonOpen('TN', 'deer', 'shotgun', '2026-11-25')!.open).toBe(true);
    expect(seasonOpen('TN', 'turkey', 'shotgun', '2027-04-20')!.open).toBe(true);
    expect(seasonOpen('TN', 'turkey', 'rifle', '2027-04-20')!.open).toBe(false);
    expect(seasonOpen('TN', 'turkey', 'muzzleloader', '2027-04-20')!.open).toBe(false);
  });
  it('is null for unsupported states and suggests TN from a location', () => {
    expect(seasonOpen(null, 'deer', 'compound', '2026-10-15')).toBeNull();
    expect(suggestState(35.93, -86.18)).toBe('TN');
    expect(suggestState(40, -86)).toBeNull();
    expect(stateSettings('TN').legalTurkeyAfter).toBe(0);
  });
});

describe('weapon settings', () => {
  it('upgrades old "bow" settings to compound and keeps turkey rifle out', async () => {
    const { withSettingDefaults } = await import('./data/types');
    const s = withSettingDefaults({ deerWeapon: 'bow' as never, turkeyWeapon: 'rifle' as never });
    expect(s.deerWeapon).toBe('compound');
    expect(s.turkeyWeapon).toBe('shotgun');
    expect(withSettingDefaults({ turkeyWeapon: 'muzzleloader' as never }).turkeyWeapon).toBe('shotgun');
    expect(withSettingDefaults(null).deerWeapon).toBe('compound');
  });
});
