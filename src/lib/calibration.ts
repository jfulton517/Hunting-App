// Learn from a property's own trail-cam activity and gently correct the forecast.
//
// The Huntability score is a weather/season model; it doesn't know that on *your* ground deer
// pour out on cold, steady-pressure mornings. This takes the daylight deer sightings you've logged
// at a place, finds which barometer and temperature conditions actually produce movement there, and
// nudges the score toward that — capped small, and only once there's enough data to trust.
import type { Sighting, SightingConditions } from './data/types';
import type { Species } from './scoring';
import { learnPattern, pressureBin, tempBin, timeBin, type PatternObs } from './patterns';

const DEER_KINDS = new Set(['buck', 'doe', 'fawn']);
const TURKEY_KINDS = new Set(['turkey', 'tom', 'jake', 'hen', 'poult']);

/** Fewest daylight sightings before we trust the property's own signal. */
export const MIN_SAMPLE = 10;
/** The nudge never moves a score by more than ±this share. */
const CAP = 0.12;

export type CalCond = Pick<SightingConditions, 'pressureTrend3h' | 'tempChange24h'>;

export interface PlaceCalibration {
  /** Daylight sightings this was learned from. */
  sample: number;
  /** Multiplier (≈0.88–1.12) for an hour's score given its conditions. */
  factor(c: CalCond): number;
  /** Plain-language reason when the conditions are ones this property favors, else null. */
  note(c: CalCond): string | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const TEMP_WORD: Record<string, string> = { colder: 'cold snaps', warmer: 'warm spells', similar: 'steady temperatures' };

/**
 * Build a calibration from a place's sightings, or null when there isn't enough daylight data.
 * Only pressure trend and temperature trend are corrected — the two factors most prone to local
 * miscalibration (station pressure, elevation, local food and cold response). Time of day is left
 * to the base model, so filtering to daylight here doesn't double-count it.
 */
export function placeCalibration(sightings: Sighting[], species: Species, now = Date.now()): PlaceCalibration | null {
  const kinds = species === 'turkey' ? TURKEY_KINDS : DEER_KINDS;
  const obs: PatternObs[] = sightings
    .filter((s) => s.weather && kinds.has(s.kind))
    .map((s) => ({ t: Date.parse(s.taken_at), cameraId: s.camera_id, c: s.weather! }))
    .filter((o) => Number.isFinite(o.t) && timeBin(o.c) !== 'night');
  if (obs.length < MIN_SAMPLE) return null;

  const pat = learnPattern(obs, [], now);
  // ratios are already clamped to [0.3, 3] in learnPattern; soften with an exponent and cap.
  const factor = (c: CalCond): number => {
    const pr = pat.pressure[pressureBin(c as SightingConditions)].ratio;
    const tp = pat.temp[tempBin(c as SightingConditions)].ratio;
    return clamp(Math.pow(pr, 0.25) * Math.pow(tp, 0.25), 1 - CAP, 1 + CAP);
  };
  const note = (c: CalCond): string | null => {
    const bits: string[] = [];
    const pb = pressureBin(c as SightingConditions);
    const tb = tempBin(c as SightingConditions);
    if (pat.pressure[pb].ratio >= 1.2 && pat.pressure[pb].count >= 3) bits.push(`${pb} pressure`);
    if (pat.temp[tb].ratio >= 1.2 && pat.temp[tb].count >= 3) bits.push(TEMP_WORD[tb]);
    if (!bits.length) return null;
    return `Your trail cams here show deer moving most on ${bits.join(' and ')}.`;
  };
  return { sample: obs.length, factor, note };
}
