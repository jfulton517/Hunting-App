// Hourly hunting-condition scoring for whitetail deer and wild turkey.
//
// Model: score = activity(time of day, season) × weather suitability × season multiplier × hunting pressure
// Each factor returns 0..1 plus a human-readable explanation so the UI can show *why*.
//
// Weights follow published field research (see docs/research.md): GPS-collar deer studies find the
// rut and time of day matter most, weather matters mostly outside the dawn/dusk peaks, the moon
// barely matters, and weekend hunting pressure cuts daylight movement into midweek. Turkey
// gobbling studies find rain, wind over ~6 mph and heat cut gobbling, rising pressure helps, and
// hunting pressure quiets birds.
import { solunarStrength, type MoonEvent, type MoonPhaseInfo, type SunDay } from './astro';
import type { SeasonPhase } from './season';
import { HOUR, MINUTE } from './time';
import { angleDiff } from './geo';
import { hpaToInHg, type HourWeather } from './weather';

export type Species = 'deer' | 'turkey';
export type Effect = 'good' | 'neutral' | 'bad';

export interface Factor {
  key: string;
  label: string;
  score: number; // 0..1
  detail: string;
  effect: Effect;
}

/** User / property settings that change how hours are scored. */
export interface ForecastPrefs {
  /** Minutes before sunrise / after sunset that are legal to hunt */
  legal?: { deer: [number, number]; turkey: [number, number] };
  /** Gun season for deer, "YYYY-MM-DD" (local dates) */
  firearmStart?: string | null;
  firearmEnd?: string | null;
  publicLand?: boolean;
  /** Open deer / spring-turkey season date ranges ("YYYY-MM-DD"), for hunting-pressure effects */
  deerSeasons?: [string, string][];
  turkeySeasons?: [string, string][];
  /** Time zone of the hunting location (for local dates/weekends) */
  tz?: string;
}

export interface HourContext {
  t: number; // start of the hour (epoch ms)
  wx: HourWeather | null; // null = beyond forecast range
  wx3hAgo: HourWeather | null;
  wx24hAgo: HourWeather | null;
  precipPrev3h: number; // inches in the 3 hours before t
  sun: SunDay;
  moonEvents: MoonEvent[];
  moon: MoonPhaseInfo;
  phase: SeasonPhase;
  /** Day's forecast mean temp minus the historical normal (°F), if known */
  tempAnomaly: number | null;
  prefs?: ForecastPrefs;
  /** Snowfall (inches) in the 24 hours before t */
  snowPrev24h?: number;
}

export interface HourScore {
  t: number;
  score: number; // 0..100
  legal: boolean;
  activity: number;
  weather: number;
  factors: Factor[];
  notes: string[];
  estimated: boolean;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const gauss = (dt: number, sigma: number) => Math.exp(-(dt * dt) / (2 * sigma * sigma));
const lerp = (x: number, x0: number, x1: number, y0: number, y1: number) => y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0));
const effectOf = (s: number): Effect => (s >= 0.8 ? 'good' : s >= 0.55 ? 'neutral' : 'bad');
const f = (key: string, label: string, score: number, detail: string): Factor => ({
  key,
  label,
  score: clamp(score),
  detail,
  effect: effectOf(clamp(score)),
});

/** Legal shooting hours (typical; many states differ — always check local regs). */
export function legalWindow(species: Species, sun: SunDay, prefs?: ForecastPrefs): [number, number] {
  const [before, after] = prefs?.legal?.[species] ?? (species === 'deer' ? [30, 30] : [30, 0]);
  return [sun.sunrise - before * MINUTE, sun.sunset + after * MINUTE];
}

const ymd = (t: number, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));

/**
 * Daylight deer movement by day of week during hunting season (Sun..Sat). An Alabama GPS-collar
 * study (Wiskirchen, Auburn) found daylight movement fell about 17% from Friday to Sunday as
 * weekend hunters went out, stayed low until Wednesday, and was highest Thursday and Friday.
 */
export const WEEKDAY_MOVEMENT = [0.85, 0.87, 0.9, 0.95, 1, 1, 0.97];

const inWindows = (day: string, w?: [string, string][]) => !!w?.some(([a, b]) => day >= a && day <= b);

/** Hunting pressure from open seasons, gun season and weekends. */
export function huntingPressure(t: number, prefs?: ForecastPrefs): { multiplier: number; middayBoost: number; label: string | null; gun: boolean } {
  const none = { multiplier: 1, middayBoost: 0, label: null, gun: false };
  if (!prefs) return none;
  const tz = prefs.tz ?? 'UTC';
  const today = ymd(t, tz);
  const gunEnd = prefs.firearmEnd ?? prefs.firearmStart;
  const gun = !!prefs.firearmStart && today >= prefs.firearmStart && today <= gunEnd!;
  if (!gun && !inWindows(today, prefs.deerSeasons)) return none;
  const weekday = new Date(today + 'T12:00:00Z').getUTCDay();
  // Weekend pressure is heaviest on public land; private land feels about 60% of it.
  const wd = 1 - (1 - WEEKDAY_MOVEMENT[weekday]) * (prefs.publicLand ? 1 : 0.6) * (gun ? 1 : 0.7);
  const dayNote =
    weekday === 4 || weekday === 5
      ? ' Thursday and Friday see the most daylight deer movement of the week in GPS studies, before weekend hunters go out.'
      : weekday === 0 || weekday === 1 || weekday === 2
        ? ' After weekend hunting, collared deer moved about 17% less in daylight, and it lasted into midweek.'
        : '';
  if (gun && prefs.firearmStart) {
    const days = Math.round((Date.parse(today) - Date.parse(prefs.firearmStart)) / 86400000);
    if (days <= 2)
      return {
        multiplier: (prefs.publicLand ? 0.93 : 0.97) * wd,
        middayBoost: 0.05,
        gun,
        label: 'Opening days of gun season: lots of hunters in the woods. Deer cut daylight movement but stay most active at dawn and dusk. Stay on stand, because other hunters can push deer to you.',
      };
    return {
      multiplier: (prefs.publicLand ? 0.9 : 0.95) * wd,
      middayBoost: 0,
      gun,
      label: `Gun season pressure: deer move less in daylight but don't go fully nocturnal. They stay most active at dawn and dusk. Hunt thick cover and escape routes away from roads.${dayNote}`,
    };
  }
  return { multiplier: wd, middayBoost: 0, gun, label: dayNote ? `Deer season is open.${dayNote}` : null };
}

/** Spring turkey season: hunting pressure quiets gobbling (though gobblers don't move less). */
export function turkeyPressure(t: number, prefs?: ForecastPrefs): { multiplier: number; label: string | null } {
  const today = ymd(t, prefs?.tz ?? 'UTC');
  const open = prefs?.turkeySeasons?.find(([a, b]) => today >= a && today <= b);
  if (!open) return { multiplier: 1, label: null };
  const weekday = new Date(today + 'T12:00:00Z').getUTCDay();
  const weekend = weekday === 0 || weekday === 6;
  if (prefs?.publicLand && weekend)
    return {
      multiplier: 0.84,
      label: 'Public-land weekend in turkey season: expect quiet birds. Hunters crowd near roads and parking (in a Louisiana study 75% of hunting happened on under 10% of the land), so walk farther in.',
    };
  return {
    multiplier: prefs?.publicLand ? 0.9 : 0.94,
    label: 'Turkey season is open. Studies found hunting pressure quiets gobbling more than anything else, though gobblers keep moving as much. Call softly and give quiet birds time.',
  };
}

function overlapMinutes(a0: number, a1: number, b0: number, b1: number) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)) / MINUTE;
}

// ---------------------------------------------------------------- shared weather factors

function pressureFactor(ctx: HourContext, species: Species): Factor {
  const wx = ctx.wx!;
  const inHg = hpaToInHg(wx.pressureHpa);
  const trend = ctx.wx3hAgo ? wx.pressureHpa - ctx.wx3hAgo.pressureHpa : 0; // hPa / 3h
  const lvl = inHg.toFixed(2);

  // Absolute pressure barely predicts deer movement on its own (the GPS-collar studies this file
  // cites), and weather APIs report sea-level-adjusted values that vary with the air mass, so a
  // reading in the high 29s is normal, not stormy. Only genuinely low pressure counts against us,
  // and then mostly because it travels with a storm (captured by the trend below).
  let abs: number;
  if (inHg >= 29.9 && inHg <= 30.4) abs = 1;
  else if (inHg > 30.4) abs = inHg <= 30.7 ? 0.92 : 0.82; // bluebird high: deer still move
  else if (inHg >= 29.7) abs = 0.95;
  else if (inHg >= 29.5) abs = 0.85;
  else if (inHg >= 29.3) abs = 0.7;
  else abs = 0.55; // genuinely low

  let tr: number;
  let trendText: string;
  if (trend > 0.7) {
    tr = 1;
    trendText = 'rising';
  } else if (trend >= -0.7) {
    tr = 0.9;
    trendText = 'steady';
  } else if (trend >= -2) {
    tr = species === 'deer' ? 0.68 : 0.55;
    trendText = 'falling';
  } else {
    // Collared deer didn't feed ahead of storms in Penn State's research; turkeys gobble less.
    tr = species === 'deer' ? 0.6 : 0.45;
    trendText = 'falling fast';
  }
  // Trend carries more weight than the absolute reading, following the research.
  let score = 0.4 * abs + 0.6 * tr;
  // A steady or rising barometer means the weather is settled, not stormy, so don't let a merely
  // below-average reading drag a calm, clear day down.
  if (trend >= -0.7) score = Math.max(score, 0.8);
  let why: string;
  if (species === 'deer') {
    why =
      trendText === 'falling fast'
        ? 'A front is approaching. GPS-collared deer didn\'t reliably feed ahead of storms, and movement drops once it hits.'
        : trendText === 'rising'
          ? 'Rising pressure after a front often brings cooler, clear weather that deer move in.'
          : trendText === 'steady'
            ? 'Steady pressure means settled weather, which supports normal movement.'
            : 'Falling pressure often rides ahead of a storm, and movement can dip as it arrives.';
  } else {
    why =
      trendText === 'falling fast' || trendText === 'falling'
        ? 'Falling pressure tends to quiet gobbling.'
        : trendText === 'rising'
          ? 'Rising pressure: research found gobbling increases as the barometer rises.'
          : 'Steady, settled pressure brings good gobbling mornings.';
  }
  return f('pressure', 'Barometer', score, `${lvl} inHg, ${trendText} (${trend >= 0 ? '+' : ''}${(trend * 0.02953).toFixed(2)} in/3h). ${why}`);
}

function precipFactor(ctx: HourContext, species: Species): Factor {
  const wx = ctx.wx!;
  const p = wx.precipIn;
  const snowing = wx.snowIn > 0.01 || (wx.weatherCode >= 71 && wx.weatherCode <= 86 && wx.weatherCode !== 80 && wx.weatherCode !== 81 && wx.weatherCode !== 82);
  if (wx.weatherCode >= 95) return f('precip', 'Precipitation', 0.1, 'Thunderstorms. Stay safe, because wildlife will hunker down.');
  if (p < 0.005) {
    if (ctx.precipPrev3h >= 0.05)
      return f('precip', 'Precipitation', 1, species === 'deer' ? 'Rain just ended, and deer often get up to feed right after.' : 'Rain just ended. Birds head to open fields to dry off and strut.');
    return f('precip', 'Precipitation', 1, wx.precipProb >= 50 ? `Dry now (${wx.precipProb}% chance later)` : 'Dry');
  }
  if (snowing && p < 0.1)
    return f('precip', 'Precipitation', species === 'deer' ? 0.95 : 0.6, species === 'deer' ? 'Light snow. Deer move well in it, and it makes tracking easier.' : 'Light snow. Turkeys will hang near roost and cover.');
  if (p < 0.02) return f('precip', 'Precipitation', species === 'deer' ? 0.9 : 0.55, species === 'deer' ? 'Drizzle. Deer keep moving in light rain, and it quiets your approach.' : 'Drizzle. Rain roughly halves gobbling in studies, so hunt open fields where birds go in rain.');
  if (p < 0.1) return f('precip', 'Precipitation', species === 'deer' ? 0.65 : 0.45, species === 'deer' ? `Light rain (${p.toFixed(2)} in/hr). Collared bucks traveled less on rainy days.` : `Light rain (${p.toFixed(2)} in/hr). Rain cut gobbling about in half in research.`);
  if (p < 0.3) return f('precip', 'Precipitation', 0.35, `Moderate rain (${p.toFixed(2)} in/hr). Movement slows.`);
  return f('precip', 'Precipitation', 0.15, `Heavy ${snowing ? 'snow' : 'rain'} (${p.toFixed(2)} in/hr). Most wildlife beds down.`);
}

// ---------------------------------------------------------------- deer

/**
 * How the dawn vs. dusk balance shifts through the deer season. Early- and late-season movement is
 * food-driven and leans to the afternoon/evening (deer feed at night and bed early, then get up to
 * feed before dark), while the rut puts bucks on their feet at first light. Without this, a cold,
 * calm late-season *morning* scored almost like a rut morning — the opposite of how it hunts.
 * Basis: late-season GPS/activity work and the "October lull" — see docs/research.md.
 */
function phaseAmPm(key: string): { am: number; pm: number } {
  switch (key) {
    case 'early':
      return { am: 0.85, pm: 1 };
    case 'lull':
      return { am: 0.9, pm: 1 };
    case 'postrut':
      return { am: 0.9, pm: 1.05 };
    case 'late':
      return { am: 0.72, pm: 1.12 };
    default:
      return { am: 1, pm: 1 }; // prerut, seeking, peak, secondrut: first light matters
  }
}

function deerActivity(ctx: HourContext, mid: number): { value: number; peak: number; factors: Factor[]; notes: string[] } {
  const { sun, moon, phase } = ctx;
  const notes: string[] = [];
  const fog = !!ctx.wx && (ctx.wx.weatherCode === 45 || ctx.wx.weatherCode === 48 || (ctx.wx.visibilityM != null && ctx.wx.visibilityM < 1000));
  const gloomy = fog || (ctx.wx?.cloudCover ?? 0) > 85;
  // Fog and heavy overcast keep the light low, so deer stay on their feet later into the morning.
  const morningWidth = gloomy ? 100 : 70;
  let morning = gauss(mid - (sun.sunrise + (gloomy ? 40 : 20) * MINUTE), morningWidth * MINUTE);
  // In the rut, collared bucks' morning peak came about two hours after sunrise (Mississippi State).
  const rutting = phase.key === 'seeking' || phase.key === 'peak';
  if (rutting) morning = Math.max(morning, 0.95 * gauss(mid - (sun.sunrise + 120 * MINUTE), 75 * MINUTE));
  let evening = gauss(mid - (sun.sunset - 30 * MINUTE), 70 * MINUTE);
  // Shift the dawn/dusk balance by season: food-driven early and late season lean to the afternoon.
  const amPm = phaseAmPm(phase.key);
  morning *= amPm.am;
  evening *= amPm.pm;
  if (phase.key === 'late' && mid > sun.civilDawn && mid < sun.solarNoon && morning > 0.3)
    notes.push('Late season: deer feed at night and bed early, so mornings are slow. The best sits are cold afternoons over high-energy food.');
  if (gloomy && morning > 0.3 && mid > sun.sunrise) notes.push(fog ? 'Fog keeps the light low, so morning movement lasts longer.' : 'Heavy overcast stretches morning movement later.');
  if (rutting && mid > sun.sunrise + 75 * MINUTE && mid < sun.sunrise + 180 * MINUTE) notes.push('Rut: GPS-collared bucks moved most about two hours after sunrise, so stay on stand through mid-morning.');
  const isNight = mid < sun.civilDawn || mid > sun.civilDusk;
  const cloud = ctx.wx?.cloudCover ?? 50;
  let midday = 0.18 + phase.middayBoost + 0.12 * (cloud / 100) + huntingPressure(mid, ctx.prefs).middayBoost;
  // Bitter cold pushes deer to feed in the warmest part of the afternoon.
  if (ctx.wx && ctx.wx.tempF < 25 && mid > sun.solarNoon && mid < sun.sunset) midday += 0.12;
  if (isNight) midday = 0.35;

  // The moon: GPS-collar studies (48 bucks in Mississippi, Penn State does, Oklahoma, South
  // Carolina) found moon phase and position change movement by only a few yards an hour, so it
  // barely counts here.
  const bright = moon.illumination;
  const crepuscular = Math.max(morning, evening) * (1 - 0.03 * Math.max(0, bright - 0.5) * 2);
  midday += 0.02 * bright * gauss(mid - sun.solarNoon, 2 * HOUR);
  const tod = Math.max(crepuscular, midday);

  const sol = solunarStrength(mid, ctx.moonEvents);
  const value = clamp(tod + 0.04 * sol.value);

  let todText: string;
  if (isNight) todText = 'Night. Deer are active, but this is outside legal shooting light.';
  else if (morning > 0.5) todText = rutting && mid > sun.sunrise + HOUR ? 'Rut mid-morning: bucks are still on their feet searching for does.' : 'Prime dawn movement as deer return to bedding cover.';
  else if (evening > 0.5) todText = 'Prime evening movement as deer head to food.';
  else if (phase.middayBoost >= 0.2) todText = `Midday, though rut activity keeps bucks moving (${phase.name.toLowerCase()}).`;
  else todText = 'Midday lull. Most deer are bedded.';
  if (cloud > 80 && !isNight && morning < 0.5 && evening < 0.5) todText += ' Overcast skies extend daytime movement.';

  if (sol.label) notes.push(sol.label);
  const moonDetail = `${moon.name} (${Math.round(bright * 100)}% lit). GPS-collar studies found the moon changes deer movement by only a few yards an hour, so it barely affects this score.`;

  return {
    value,
    peak: Math.max(morning, evening),
    notes,
    factors: [
      f('time', 'Time of day', tod, todText),
      f('solunar', 'Solunar', 0.75 + 0.1 * sol.value, `${sol.label ?? 'Not in a solunar period'}. Studies of collared bucks found moon position (overhead/underfoot) didn't predict movement.`),
      f('moon', 'Moon phase', bright > 0.85 ? 0.78 : bright < 0.15 ? 0.82 : 0.8, moonDetail),
    ],
  };
}

function deerTemperature(ctx: HourContext): Factor {
  const wx = ctx.wx!;
  const drop = ctx.wx24hAgo ? ctx.wx24hAgo.tempF - wx.tempF : 0;
  let s: number;
  let detail: string;
  if (ctx.tempAnomaly != null) {
    const a = ctx.tempAnomaly;
    s = a <= 0 ? lerp(a, -12, 0, 1, 0.72) : lerp(a, 0, 14, 0.72, 0.25);
    detail = `${Math.round(wx.tempF)}°F. The day runs ${Math.abs(Math.round(a))}° ${a <= 0 ? 'colder' : 'warmer'} than normal. ${
      a <= -6 ? 'A cold snap is a top movement trigger.' : a >= 8 ? 'Unseasonable warmth suppresses daylight movement.' : ''
    }`;
  } else {
    const t = wx.tempF;
    s = t < 35 ? 0.95 : t < 50 ? lerp(t, 35, 50, 0.95, 0.75) : lerp(t, 50, 70, 0.75, 0.3);
    detail = `${Math.round(wx.tempF)}°F. ${t < 40 ? 'Cool temps keep deer comfortable on their feet.' : t > 60 ? 'Warm temps keep deer bedded longer.' : ''}`;
  }
  if (drop >= 10) {
    s += 0.15;
    detail += ` Down ${Math.round(drop)}° from yesterday, which is a strong trigger.`;
  }
  if (wx.tempF < 5) {
    s = Math.min(s, 0.75);
    detail += ' Bitter cold, so expect deer to conserve energy and feed in the afternoon.';
  }
  return f('temp', 'Temperature', s, detail.trim());
}

function deerWind(ctx: HourContext): Factor {
  const { windMph: w, gustMph: g } = ctx.wx!;
  let s: number;
  let d: string;
  // Research hasn't found a dependable wind speed where deer stop moving; light wind was best
  // in Oklahoma's GPS study and very strong wind cut movement.
  if (w < 3) [s, d] = [0.85, 'Nearly calm. Deer can hear well and scent pools around you, so move quietly.'];
  else if (w <= 12) [s, d] = [1, 'A light, steady breeze that carries scent predictably.'];
  else if (w <= 18) [s, d] = [0.85, 'Breezy. Deer still move; they favor sheltered, downwind-side cover.'];
  else if (w <= 24) [s, d] = [0.6, 'Windy. Movement tends to drop (it fell sharply at 15–19 mph in one Oklahoma GPS study) and deer bed in leeward cover.'];
  else [s, d] = [0.28, 'Very windy. Most deer bed in sheltered cover and movement drops sharply.'];
  if (g > 28) s -= 0.1;
  // Gusty or shifting wind swirls scent, so deer pick hunters off more easily.
  const prev = ctx.wx3hAgo;
  const shift = prev && prev.windMph >= 3 && w >= 3 ? angleDiff(prev.windDirDeg, ctx.wx!.windDirDeg) : 0;
  const swirling = g - w > 12 || shift > 60;
  if (swirling) {
    s -= 0.1;
    d += ` ${shift > 60 ? `The wind has shifted ${Math.round(shift)}° in 3 hours` : 'Gusty'}, so expect it to swirl. Check the wind often.`;
  }
  return f('wind', 'Wind', s, `${Math.round(w)} mph${g > w + 8 ? `, gusts ${Math.round(g)}` : ''}. ${d}`);
}

// ---------------------------------------------------------------- turkey

function turkeyActivity(ctx: HourContext, mid: number, fall: boolean): { value: number; factors: Factor[]; notes: string[] } {
  const { sun, phase } = ctx;
  const notes: string[] = [];
  const sinceSunrise = (mid - sun.sunrise) / HOUR;
  let tod: number;
  let text: string;
  if (mid < sun.civilDawn - 30 * MINUTE || mid > sun.civilDusk) {
    tod = 0.05;
    text = 'Birds are on the roost.';
  } else if (!fall) {
    // Gobbling: highest from 30 min before sunrise to ~2.5 h after, with about 70–75% of it in the
    // first hour around sunrise (Wightman et al. 2022; Wisconsin call counts).
    const flyDown =
      sinceSunrise < -0.5 ? gauss(sinceSunrise + 0.5, 0.45) : sinceSunrise <= 1 ? 1 : sinceSunrise <= 2.5 ? lerp(sinceSunrise, 1, 2.5, 1, 0.6) : 0.6 * gauss(sinceSunrise - 2.5, 0.8);
    const lateMorning = sinceSunrise >= 2.5 && sinceSunrise <= 6.5 ? 0.5 + phase.middayBoost : 0;
    const flyUp = gauss(mid - (sun.sunset - HOUR), 60 * MINUTE) * 0.45;
    tod = Math.max(flyDown, lateMorning, flyUp, 0.3);
    text =
      flyDown >= Math.max(lateMorning, flyUp, 0.3)
        ? sinceSunrise < 0
          ? 'Gobbling from the roost. Get set up close and quietly.'
          : sinceSunrise <= 1
            ? 'Peak gobbling: most gobbling happens from 30 minutes before sunrise to an hour after.'
            : 'Fly-down and strut time. Gobbling tapers off over the next hour or two.'
        : lateMorning >= Math.max(flyUp, 0.3)
          ? 'Late morning. Toms that hens have left often come to a call.'
          : flyUp > 0.3
            ? 'Birds drift toward roost areas. Do not bump the roost.'
            : 'Afternoon lull. Birds are loafing and dusting.';
  } else {
    const morning = gauss(sinceSunrise - 1, 1.3) * 0.95;
    const evening = gauss(mid - (sun.sunset - 2 * HOUR), 90 * MINUTE) * 0.8;
    tod = Math.max(morning, evening, 0.4 + phase.middayBoost);
    text = morning >= evening && morning > 0.5 ? 'Flocks are leaving the roost to feed.' : evening > 0.5 ? 'Afternoon feeding before roosting.' : 'Midday. Flocks loaf near food and cover.';
  }
  const sol = solunarStrength(mid, ctx.moonEvents);
  if (sol.label && sol.value > 0.5) notes.push(sol.label);
  return {
    value: clamp(tod + 0.1 * sol.value),
    notes,
    factors: [
      f('time', 'Time of day', tod, text),
      f('solunar', 'Solunar', 0.6 + 0.4 * sol.value, (sol.label ?? 'Not in a solunar period') + '. This has a minor effect on turkeys.'),
    ],
  };
}

function turkeyWind(ctx: HourContext): Factor {
  const w = ctx.wx!.windMph;
  let s: number;
  let d: string;
  // Gobbling dropped most once wind passed ~10 km/h (6 mph) in Wightman et al. 2022.
  if (w <= 6) [s, d] = [1, 'Calm, so gobbles carry far and birds hear your calls.'];
  else if (w <= 10) [s, d] = [0.7, 'Breezy. Research shows gobbling drops once wind tops about 6 mph, and gobbles don\'t carry as far.'];
  else if (w <= 15) [s, d] = [0.5, 'Windy, so gobbling drops and birds can be hard to hear. Hunt sheltered hollows.'];
  else if (w <= 20) [s, d] = [0.35, "Strong wind. Turkeys can't hear threats, so they head to open fields."];
  else [s, d] = [0.2, 'Very windy, which makes for tough calling conditions.'];
  return f('wind', 'Wind', s, `${Math.round(w)} mph. ${d}`);
}

function turkeySky(ctx: HourContext): Factor {
  const wx = ctx.wx!;
  const morning = ctx.t < ctx.sun.sunrise + 3 * HOUR;
  if (wx.weatherCode === 45 || wx.weatherCode === 48) return f('sky', 'Sky', 0.6, 'Fog. Birds often stay on the roost longer.');
  if (!morning) return f('sky', 'Sky', 0.85, `${Math.round(wx.cloudCover)}% cloud cover`);
  if (wx.cloudCover < 30) return f('sky', 'Sky', 1, 'A clear morning, which brings good gobbling.');
  if (wx.cloudCover < 75) return f('sky', 'Sky', 0.9, 'Partly cloudy.');
  return f('sky', 'Sky', 0.8, 'Overcast. Fly-down can be later; older studies tied cloud cover to lighter gobbling.');
}

function turkeyTemp(ctx: HourContext): Factor {
  const t = ctx.wx!.tempF;
  let s: number;
  let d = '';
  // Warmer mornings meant less gobbling in Wightman et al. 2022.
  if (t < 20) [s, d] = [0.45, 'Frigid, so birds stay on the roost late.'];
  else if (t < 32) [s, d] = [0.75, 'Cold, so expect a late start to gobbling.'];
  else if (t <= 55) [s, d] = [1, 'Cool, which is good gobbling weather.'];
  else if (t <= 70) [s, d] = [lerp(t, 55, 70, 1, 0.82), 'Mild. Gobbling tends to drop as mornings warm.'];
  else if (t <= 85) [s, d] = [lerp(t, 70, 85, 0.82, 0.6), 'Warm. Research found gobbling drops on warmer days; birds seek shade by midday.'];
  else [s, d] = [0.5, 'Hot, so gobbling and activity are limited to early and late.'];
  return f('temp', 'Temperature', s, `${Math.round(t)}°F. ${d}`.trim());
}

// ---------------------------------------------------------------- public

const NEUTRAL_WEATHER = 0.72;

/**
 * Scores above 80 bend toward 100 instead of hitting it, so the best days still rank by weather
 * (a calm peak-gobbling morning beats a breezy one) rather than all capping at 10.
 */
export function softTop(raw: number): number {
  if (raw <= 0.8) return clamp(raw);
  return 0.8 + 0.2 * (1 - Math.exp(-(raw - 0.8) / 0.2));
}

export function scoreHour(species: Species, ctx: HourContext): HourScore {
  const mid = ctx.t + 30 * MINUTE;
  const [l0, l1] = legalWindow(species, ctx.sun, ctx.prefs);
  const legal = overlapMinutes(ctx.t, ctx.t + HOUR, l0, l1) >= 20;
  const fall = 'season' in ctx.phase && (ctx.phase as { season: string }).season !== 'spring';

  const act = species === 'deer' ? deerActivity(ctx, mid) : turkeyActivity(ctx, mid, fall);
  const notes = [...act.notes];
  const factors = [...act.factors];

  let weather: number;
  const estimated = ctx.wx == null;
  if (!ctx.wx) {
    weather = NEUTRAL_WEATHER;
  } else {
    // What matters most shifts with the season. In food-driven early/late season, temperature and
    // cold fronts drive feeding, so temp carries the most weight. In the rut, bucks move in almost
    // any weather, so weather matters less overall (also handled by the peak lift below) and among
    // the weather factors timing/temperature even out. See docs/research.md.
    const foodDriven = ['early', 'lull', 'postrut', 'late'].includes(ctx.phase.key);
    const deerWeights = foodDriven
      ? { pressure: 0.12, temp: 0.48, wind: 0.16, precip: 0.24 }
      : ctx.phase.key === 'seeking' || ctx.phase.key === 'peak'
        ? { pressure: 0.15, temp: 0.3, wind: 0.22, precip: 0.33 }
        : { pressure: 0.14, temp: 0.37, wind: 0.2, precip: 0.29 };
    const weighted: [Factor, number][] =
      species === 'deer'
        ? [
            [pressureFactor(ctx, 'deer'), deerWeights.pressure],
            [deerTemperature(ctx), deerWeights.temp],
            [deerWind(ctx), deerWeights.wind],
            [precipFactor(ctx, 'deer'), deerWeights.precip],
          ]
        : [
            [turkeyWind(ctx), 0.3],
            [precipFactor(ctx, 'turkey'), 0.25],
            [pressureFactor(ctx, 'turkey'), 0.2],
            [turkeySky(ctx), 0.1],
            [turkeyTemp(ctx), 0.15],
          ];
    weather = weighted.reduce((s, [fa, w]) => s + fa.score * w, 0);
    // A single severe factor (storm, gale) should dominate rather than be averaged away.
    const worst = Math.min(...weighted.map(([fa]) => fa.score));
    if (worst < 0.3) weather = Math.min(weather, 0.35 + worst);
    // Deer: weather mostly changes movement outside the dawn/dusk peaks. At the peaks deer move
    // anyway (Webb 2010, Oklahoma; Goethlich 2019, South Carolina), so so-so weather counts less.
    if (species === 'deer' && 'peak' in act && worst >= 0.3 && weather < 0.85) weather += (0.85 - weather) * 0.3 * (act as { peak: number }).peak;
    factors.push(...weighted.map(([fa]) => fa));

    // Turkeys: rain was the biggest gobbling suppressor in Wightman et al. 2022 (about half as
    // much gobbling), so in the spring morning window it counts on top of the weather average.
    if (species === 'turkey' && !fall && ctx.wx.precipIn >= 0.01 && ctx.t < ctx.sun.sunrise + 3 * HOUR && ctx.wx.weatherCode < 95) {
      weather *= 0.8;
      notes.push('Rain this morning: gobbling drops by about half in rain. Birds head to open fields once it lets up.');
    }

    // Snow: fresh snow gets deer moving; snow cover plus cold pushes them to food in daylight.
    if (species === 'deer') {
      const depth = ctx.wx.snowDepthIn ?? 0;
      if ((ctx.snowPrev24h ?? 0) >= 0.5 && ctx.wx.snowIn < 0.1) {
        weather = clamp(weather + 0.06);
        notes.push('Fresh snow just ended. Deer get up and move, and tracks show you exactly where.');
      }
      if (depth >= 1 && ctx.wx.tempF < 32) {
        weather = clamp(weather + 0.05);
        factors.push(f('snow', 'Snow cover', 0.9, `${depth.toFixed(0)}" of snow on the ground. Deer burn more energy and feed in daylight, especially afternoons over food.`));
      }
    }

    // Cold front passage: pressure up and temperature down over the last day.
    if (species === 'deer' && ctx.wx24hAgo) {
      const dp = ctx.wx.pressureHpa - ctx.wx24hAgo.pressureHpa;
      const dt = ctx.wx24hAgo.tempF - ctx.wx.tempF;
      if (dp >= 4 && dt >= 8) {
        weather = clamp(weather + 0.05);
        notes.push('A cold front just passed. Cooler weather helps daylight movement, though GPS studies show fronts aren\'t a sure trigger.');
      }
    }
  }

  factors.push(
    f('season', 'Season', clamp(ctx.phase.multiplier / 1.2), `${ctx.phase.name}. ${ctx.phase.note}`),
  );

  const pressure = species === 'deer' ? huntingPressure(mid, ctx.prefs) : turkeyPressure(mid, ctx.prefs);
  if (pressure.label) factors.push(f('hunting_pressure', 'Hunting pressure', pressure.multiplier >= 1 ? 0.85 : pressure.multiplier, pressure.label));
  // Hunted deer cut daylight movement most at midday and least at dawn/dusk (Penn State; Alabama).
  const peakness = 'peak' in act ? (act as { peak: number }).peak : 0;
  const pressureMult = 1 - (1 - pressure.multiplier) * (1 - 0.4 * peakness);
  const raw = weather * (0.3 + 0.7 * act.value) * ctx.phase.multiplier * pressureMult;
  return {
    t: ctx.t,
    score: Math.round(softTop(raw) * 100),
    legal,
    activity: act.value,
    weather,
    factors,
    notes,
    estimated,
  };
}

/** HuntWise-style 1–10 "Huntability" shown to users (internal scores are 0–100). */
export function huntability(score: number): string {
  return Math.max(1, score / 10).toFixed(1);
}

export function scoreLabel(score: number): { label: string; tone: 'excellent' | 'good' | 'fair' | 'poor' } {
  if (score >= 75) return { label: 'Excellent', tone: 'excellent' };
  if (score >= 60) return { label: 'Good', tone: 'good' };
  if (score >= 42) return { label: 'Fair', tone: 'fair' };
  return { label: 'Poor', tone: 'poor' };
}
