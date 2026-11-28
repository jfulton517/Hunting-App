// Is deer activity on a camera picking up or dropping off? Rising daylight activity is often
// the first sign of the rut kicking in; a drop often means pressure or a food change.
import type { Sighting } from './data/types';
import { timeBin } from './patterns';
import { DAY } from './time';
import { groupVisits } from './visits';

export interface CameraTrend {
  recent: number; // daylight visits in the last 7 days
  prior: number; // daylight visits in the 21 days before that
  perWeekPrior: number;
  trend: 'rising' | 'falling' | 'steady' | 'quiet';
  text: string;
}

const DEER = ['buck', 'doe', 'fawn'];

/** Daylight deer visits this week compared with the weekly average of the three weeks before. */
export function cameraTrend(sightings: Sighting[], cameraId: string, now = Date.now()): CameraTrend {
  const mine = sightings.filter((s) => s.camera_id === cameraId && s.status === 'confirmed' && DEER.includes(s.kind) && Date.parse(s.taken_at) > now - 28 * DAY);
  const visits = groupVisits(mine).filter((v) => !v.lead.weather || timeBin(v.lead.weather) !== 'night');
  const recent = visits.filter((v) => Date.parse(v.lead.taken_at) > now - 7 * DAY).length;
  const prior = visits.length - recent;
  const perWeekPrior = prior / 3;
  let trend: CameraTrend['trend'];
  if (recent + prior === 0) trend = 'quiet';
  else if (recent >= 2 && recent >= perWeekPrior * 1.5 + 0.5) trend = 'rising';
  else if (perWeekPrior >= 1 && recent <= perWeekPrior * 0.5) trend = 'falling';
  else trend = 'steady';
  const text =
    trend === 'quiet'
      ? 'No daylight deer activity in the last 4 weeks.'
      : trend === 'rising'
        ? `Daylight activity is picking up: ${recent} visit${recent === 1 ? '' : 's'} this week vs about ${perWeekPrior.toFixed(1)} a week before.`
        : trend === 'falling'
          ? `Daylight activity has dropped: ${recent} this week vs about ${perWeekPrior.toFixed(1)} a week before. Pressure or a food change may be pushing deer elsewhere.`
          : `Daylight activity is steady (${recent} this week).`;
  return { recent, prior, perWeekPrior, trend, text };
}
