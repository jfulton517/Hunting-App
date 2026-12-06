import type { UserSettings } from './data/types';
import { gunWindow, seasonWindows } from './regs';
import type { ForecastPrefs } from './scoring';

/** Settings that change how hours are scored. */
export function prefsFromSettings(s: UserSettings, land?: 'public' | 'private' | null): ForecastPrefs {
  // The hunter's own gun-season dates win over the general setting.
  const gun = gunWindow(s.customSeasons ?? []);
  return {
    legal: { deer: [s.legalDeerBefore, s.legalDeerAfter], turkey: [s.legalTurkeyBefore, s.legalTurkeyAfter] },
    firearmStart: gun?.start ?? s.firearmStart,
    firearmEnd: gun?.end ?? s.firearmEnd,
    // A place's own land type wins over the general setting.
    publicLand: land ? land === 'public' : s.publicLand,
    deerSeasons: seasonWindows(s.stateCode, 'deer', s.customSeasons ?? []),
    turkeySeasons: seasonWindows(s.stateCode, 'turkey', s.customSeasons ?? []),
  };
}
