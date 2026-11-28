import type { UserSettings } from './data/types';
import type { ForecastPrefs } from './scoring';

/** Settings that change how hours are scored. */
export function prefsFromSettings(s: UserSettings): ForecastPrefs {
  return {
    legal: { deer: [s.legalDeerBefore, s.legalDeerAfter], turkey: [s.legalTurkeyBefore, s.legalTurkeyAfter] },
    firearmStart: s.firearmStart,
    firearmEnd: s.firearmEnd,
    publicLand: s.publicLand,
  };
}
