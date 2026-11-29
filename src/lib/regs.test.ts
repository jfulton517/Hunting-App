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

describe('any state', () => {
  it('uses the hunter\'s own season dates outside Tennessee', async () => {
    const { seasonOpen, customSegments, gunWindow, stateSettings, regsLink, sanitizeSeasonLookup } = await import('./regs');
    const ky = [
      { kind: 'archery' as const, start: '2026-09-05', end: '2027-01-18' },
      { kind: 'muzzleloader' as const, start: '2026-10-17', end: '2026-10-18' },
      { kind: 'gun' as const, start: '2026-11-14', end: '2026-11-29' },
      { kind: 'turkey_spring' as const, start: '2027-04-17', end: '2027-05-09' },
    ];
    expect(seasonOpen('KY', 'deer', 'rifle', '2026-11-20', ky)!.open).toBe(true);
    expect(seasonOpen('KY', 'deer', 'rifle', '2026-12-10', ky)!.open).toBe(false);
    expect(seasonOpen('KY', 'deer', 'longbow', '2026-12-10', ky)!.open).toBe(true);
    expect(seasonOpen('KY', 'deer', 'muzzleloader', '2026-10-17', ky)!.open).toBe(true);
    expect(seasonOpen('KY', 'turkey', 'shotgun', '2027-04-20', ky)!.open).toBe(true);
    expect(seasonOpen('KY', 'deer', 'compound', '2026-10-01', [])).toBeNull(); // no dates yet: don't skip days
    expect(seasonOpen('KY', 'turkey', 'shotgun', '2026-10-01', ky.slice(0, 3))).toBeNull();
    // Crossbows can be excluded from archery season
    const noX = customSegments([{ kind: 'archery', start: '2026-10-01', end: '2026-10-31', crossbow: false }]);
    expect(noX[0].weapons).not.toContain('crossbow');
    expect(gunWindow(ky)).toEqual({ start: '2026-11-14', end: '2026-11-29' });
    expect(stateSettings('KY')).toMatchObject({ stateCode: 'KY', legalDeerBefore: 30 });
    expect(regsLink('KY')).toMatch(/Kentucky/);
    const r = sanitizeSeasonLookup({ seasons: [{ kind: 'gun', start: '2026-11-14', end: '2026-11-29' }, { kind: 'bogus', start: 'x', end: 'y' }, { kind: 'archery', start: '2026-10-01', end: '2026-09-01' }], legal: { deerBefore: 30, deerAfter: 999 }, sources: [{ url: 'javascript:x' }, { title: 'KDFWR', url: 'https://fw.ky.gov' }] });
    expect(r.seasons).toHaveLength(1);
    expect(r.legal.deerAfter).toBeNull();
    expect(r.sources).toEqual([{ title: 'KDFWR', url: 'https://fw.ky.gov' }]);
  });

  it('applies custom gun dates to hunting pressure', async () => {
    const { prefsFromSettings } = await import('./prefs');
    const { DEFAULT_SETTINGS } = await import('./data/types');
    const p = prefsFromSettings({ ...DEFAULT_SETTINGS, customSeasons: [{ kind: 'gun', start: '2026-11-14', end: '2026-11-29' }] });
    expect(p.firearmStart).toBe('2026-11-14');
  });

  it('lists state scent laws', async () => {
    const { scentLaws } = await import('./scentCoach');
    expect(scentLaws('VA', 'Virginia')[0].text).toMatch(/Virginia is reported to ban natural deer urine/);
    expect(scentLaws('OH', 'Ohio')[0].text).toMatch(/Check Ohio's rules/);
  });
});
