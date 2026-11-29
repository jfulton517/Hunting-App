// What makes a particular stand good or bad right now, beyond the wind: how recently it was
// hunted, the food near it for this time of season, thermals on its terrain, whether your
// scent would drift into the bedding area, and whether its camera shows rising activity.
import type { Camera, FoodType, Hunt, Sighting, Stand, Terrain } from './data/types';
import { angleDiff } from './geo';
import type { TimeBin } from './patterns';
import { cameraTrend } from './trends';
import { DAY, HOUR } from './time';
import { compass } from './weather';

export interface StandFactor {
  delta: number; // added to the stand's ranking score
  text: string;
  bad?: boolean;
}

const COMPASS_DEG: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

/** Stands hunted recently get pressured: deer notice and avoid them. */
export function restFactor(stand: Stand, hunts: Hunt[], now: number): StandFactor | null {
  const here = hunts.filter((h) => h.stand_id === stand.id && Date.parse(h.started_at) < now && Date.parse(h.started_at) > now - 7 * DAY);
  if (!here.length) return null;
  const last3 = here.filter((h) => Date.parse(h.started_at) > now - 3 * DAY).length;
  const lastEnd = Math.max(...here.map((h) => Date.parse(h.ended_at ?? h.started_at)));
  const hoursSince = (now - lastEnd) / HOUR;
  if (last3 >= 2) return { delta: -1.2, text: `Hunted ${last3} times in the last 3 days. Rest it if you can.`, bad: true };
  if (hoursSince < 20) return { delta: -0.6, text: 'Hunted within the last day, so deer may still be wary.', bad: true };
  if (here.length >= 3) return { delta: -0.5, text: `Hunted ${here.length} times this week.`, bad: true };
  return { delta: 0, text: `Last hunted ${Math.max(1, Math.round(hoursSince / 24))} day${Math.round(hoursSince / 24) === 1 ? '' : 's'} ago.` };
}

const FOOD_NAME: Record<FoodType, string> = {
  acorns: 'acorns',
  ag_standing: 'standing crops',
  ag_cut: 'cut crop field',
  food_plot: 'food plot',
  browse: 'browse/thick cover',
  water: 'water',
  none: 'travel route',
};

/** How much deer want the food near this stand at this point in the season and time of day. */
export function foodFactor(food: FoodType | null | undefined, seasonKey: string, bin: TimeBin, tempF: number | null, snowIn: number): StandFactor | null {
  if (!food) return null;
  const early = seasonKey === 'early' || seasonKey === 'lull';
  const rut = seasonKey === 'seeking' || seasonKey === 'peak' || seasonKey === 'secondrut';
  const late = seasonKey === 'late' || seasonKey === 'postrut';
  const cold = (tempF != null && tempF < 25) || snowIn >= 1;
  const eve = bin === 'dusk';
  let d = 0;
  let why = '';
  switch (food) {
    case 'acorns':
      d = early ? 1 : seasonKey === 'prerut' ? 0.6 : rut ? 0.2 : -0.3;
      why = early ? 'Acorns are the top food early in the season.' : late ? 'Acorns are mostly gone by late season.' : 'Acorns are still pulling deer.';
      break;
    case 'ag_standing':
      d = early ? 0.6 : late ? 0.6 + (cold ? 0.4 : 0) : 0.3;
      why = late ? 'Standing crops give late-season deer food and cover together.' : 'Standing crops draw deer, especially evenings.';
      break;
    case 'ag_cut':
      d = late ? 1 + (cold ? 0.4 : 0) : early ? 0.3 : 0.2;
      why = late ? 'Waste grain in cut fields is a late-season magnet, best on cold afternoons.' : 'Cut fields get used mostly at night until late season.';
      break;
    case 'food_plot':
      d = late ? 1 + (cold ? 0.4 : 0) : early ? 0.6 : 0.3;
      why = late ? 'Late-season food plots are prime on cold evenings.' : 'Food plots are best on evening sits.';
      break;
    case 'browse':
      d = rut ? 0.5 : late && cold ? 0.3 : 0.2;
      why = rut ? 'Thick cover near doe bedding is where bucks cruise during the rut.' : 'Browse and thick cover give steady daytime use.';
      break;
    case 'water':
      d = tempF != null && tempF > 70 ? 0.8 : 0;
      why = tempF != null && tempF > 70 ? 'Hot weather sends deer to water before dark.' : 'Water matters most in hot weather.';
      break;
    case 'none':
      d = rut ? 0.5 : 0;
      why = rut ? 'Travel routes and funnels shine while bucks are cruising.' : 'Travel route between bedding and food.';
      break;
  }
  const feeding = food === 'acorns' || food === 'ag_standing' || food === 'ag_cut' || food === 'food_plot';
  if (feeding && bin === 'dawn') {
    d -= 0.5;
    why += ' Food stands are risky in the morning: deer still feeding can see or wind you walking in.';
  } else if (feeding && eve) d += 0.3;
  return { delta: d, text: `${FOOD_NAME[food][0].toUpperCase()}${FOOD_NAME[food].slice(1)}: ${why}` };
}

/** Cool air sinks (early morning, evening) and warm air rises (midday): scent follows it. */
export function thermalFactor(terrain: Terrain | null | undefined, t: number, sunrise: number, sunset: number): StandFactor | null {
  if (!terrain || terrain === 'flat') return null;
  const rising = t > sunrise + 1.5 * HOUR && t < sunset - 1 * HOUR;
  if (rising) {
    if (terrain === 'bottom') return { delta: -0.4, text: 'Midday thermals rise out of the bottom and carry your scent up toward deer bedded on the slopes.', bad: true };
    if (terrain === 'ridge') return { delta: 0.2, text: 'Rising thermals lift your scent off the ridge, above deer below.' };
    return { delta: 0, text: 'Rising thermals carry scent uphill from this hillside.' };
  }
  if (terrain === 'ridge') return { delta: -0.3, text: 'Cool sinking air pulls your scent down off the ridge toward deer below.', bad: true };
  if (terrain === 'bottom') return { delta: -0.2, text: 'Cool air pools in the bottom, so your scent can swirl and hang.', bad: true };
  return { delta: -0.1, text: 'Sinking thermals pull scent downhill from this hillside.' };
}

/** Never let the wind carry your scent into the bedding area. */
export function beddingFactor(stand: Stand, windDeg: number | null): StandFactor | null {
  if (!stand.bedding || windDeg == null) return null;
  const downwind = (windDeg + 180) % 360;
  if (angleDiff(COMPASS_DEG[stand.bedding], downwind) < 60) return { delta: -2, text: `Your scent would blow into the bedding area to the ${stand.bedding}.`, bad: true };
  return { delta: 0.3, text: `Bedding to the ${stand.bedding} stays upwind of you.` };
}

/** Walking in: don't cross toward bedding, and don't let your trail blow into it. */
export function accessAdvice(stand: Stand, windDeg: number | null): string | null {
  if (!stand.access) return null;
  const parts = [`Walk in from the ${stand.access}.`];
  if (stand.bedding && angleDiff(COMPASS_DEG[stand.access], COMPASS_DEG[stand.bedding]) < 60)
    parts.push(`Your access comes from the same side as the bedding (${stand.bedding}). Go in early and quietly, or use another route.`);
  if (windDeg != null && stand.bedding && angleDiff(COMPASS_DEG[stand.bedding], (windDeg + 180) % 360) < 60)
    parts.push(`With a ${compass(windDeg)} wind, your trail scent drifts toward the bedding area.`);
  return parts.join(' ');
}

/** The camera at this stand shows deer activity picking up or dropping off. */
export function cameraTrendFactor(stand: Stand, cameras: Camera[], sightings: Sighting[], now: number): StandFactor | null {
  const cam = cameras.find((c) => c.stand_id === stand.id);
  if (!cam) return null;
  const tr = cameraTrend(sightings, cam.id, now);
  if (tr.trend === 'rising') return { delta: 0.6, text: `${cam.name}: ${tr.text}` };
  if (tr.trend === 'falling') return { delta: -0.4, text: `${cam.name}: ${tr.text}`, bad: true };
  return null;
}
