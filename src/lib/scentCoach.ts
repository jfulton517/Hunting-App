// Wind & scent coach: where your scent is going right now, which way to face and hunt, how
// thermals change it through the day, which stands work, and scent-control tips and laws.
// Pure functions so it's testable and works offline.
import type { Stand, Terrain } from './data/types';
import { angleDiff, bearingDeg, distanceM, formatDistance } from './geo';
import { HOUR } from './time';
import { compass, compass8 } from './weather';
import { windFit } from './wind';

export type Thermal = 'falling' | 'rising' | 'switching';

export interface ScentInput {
  /** Degrees the wind blows FROM */
  windFromDeg: number;
  windMph: number;
  gustMph: number | null;
  /** Wind direction 3 hours ago, to spot shifting wind */
  windFromDeg3h?: number | null;
  t: number;
  sunrise: number;
  sunset: number;
  /** Phone's heading (degrees the top of the phone points), when the compass is on */
  heading?: number | null;
  terrain?: Terrain | null;
  stands?: Stand[];
  /** Where the hunter is (GPS), to show bearing and distance to stands */
  here?: { lat: number; lon: number } | null;
}

export interface StandNow {
  stand: Stand;
  ok: boolean;
  text: string;
  bearing: number | null;
  distance: string | null;
}

export interface ScentAdvice {
  /** Direction your scent travels (degrees) */
  scentToDeg: number;
  /** Half-width of the scent cone in degrees (wider when gusty, light or shifting) */
  coneHalf: number;
  /** What's moving your scent most: steady wind, thermals, or both */
  driver: 'wind' | 'thermals' | 'both';
  thermal: Thermal;
  thermalText: string;
  steady: boolean;
  /** Direction to face / watch: deer coming from here can't smell you */
  faceDeg: number;
  headline: string;
  /** Relative to the phone: how far to turn to face the wind (negative = left) */
  turn: { deg: number; text: string } | null;
  approach: string;
  tips: string[];
  stands: StandNow[];
}

/** Signed difference b − a, in −180..180 (positive = clockwise / turn right). */
export function signedDiff(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

export function thermalAt(t: number, sunrise: number, sunset: number): Thermal {
  // Cool, sinking air from evening through early morning; warming, rising air through midday.
  if (t < sunrise + 1.5 * HOUR || t > sunset - 0.5 * HOUR) return 'falling';
  if (t < sunrise + 3 * HOUR || t > sunset - 2 * HOUR) return 'switching';
  return 'rising';
}

const THERMAL_TEXT: Record<Thermal, string> = {
  falling: 'Thermals are falling: cool air sinks, so your scent drains downhill and pools in creek bottoms and low ground. Keep deer travel above you or crosswind, not below you.',
  rising: 'Thermals are rising: sun-warmed air lifts your scent uphill. Deer below you are safer; deer traveling a ridge or bench above you can catch it.',
  switching: 'Thermals are switching: expect your scent to swirl for the next hour. Stay put and still rather than moving, and watch your wind checker.',
};

export function scentAdvice(input: ScentInput): ScentAdvice {
  const { windFromDeg: from, windMph } = input;
  const scentToDeg = (from + 180) % 360;
  const gust = input.gustMph ?? windMph;
  const shift = input.windFromDeg3h != null && windMph >= 3 ? angleDiff(input.windFromDeg3h, from) : 0;
  const steady = windMph >= 4 && gust - windMph <= 10 && shift <= 45;
  const thermal = thermalAt(input.t, input.sunrise, input.sunset);
  const driver: ScentAdvice['driver'] = windMph < 3 ? 'thermals' : windMph < 7 ? 'both' : 'wind';
  let coneHalf = steady ? 25 : 40;
  if (driver === 'thermals') coneHalf = 70;
  if (gust - windMph > 12 || shift > 60) coneHalf = Math.max(coneHalf, 55);

  const tips: string[] = [];
  if (driver === 'thermals') tips.push('Wind is light, so thermals carry your scent more than the breeze does. Use a wind checker (milkweed or powder) often.');
  if (!steady && windMph >= 3) tips.push(shift > 45 ? `The wind has shifted ${Math.round(shift)}° in 3 hours. Pick a stand that also works if it keeps turning.` : `Gusts to ${Math.round(gust)} mph swirl your scent. Hunt stands with open cover downwind, and avoid tight hollows where wind eddies.`);
  if (windMph > 15) tips.push('Strong wind: deer bed tight and move less, and sound carries poorly. Hunt the downwind side of thick cover and leeward slopes where they shelter.');
  if (input.terrain === 'bottom' && thermal === 'falling') tips.push('Your stand is in a bottom: with falling thermals, scent pools around you. A slightly higher stand on the edge works better this time of day.');
  if (input.terrain === 'ridge' && thermal === 'rising') tips.push('On a ridge with rising thermals your scent goes up and away, a good time for ridge stands.');
  if (input.terrain === 'hillside') tips.push(thermal === 'rising' ? 'Hillside: rising thermals carry your scent up the slope. Deer traveling the bench above you are at risk.' : 'Hillside: falling thermals carry your scent down the slope toward the bottom.');

  let turn: ScentAdvice['turn'] = null;
  if (input.heading != null) {
    const d = Math.round(signedDiff(input.heading, from));
    turn =
      Math.abs(d) <= 20
        ? { deg: d, text: "You're facing into the wind ✓. Deer in front of you can't smell you." }
        : { deg: d, text: `Turn ${d > 0 ? 'right' : 'left'} ${Math.abs(d)}° to face into the wind.` };
  }

  const stands: StandNow[] = (input.stands ?? []).map((s) => {
    const fit = windFit(s, from);
    const bearing = input.here && s.lat != null && s.lon != null ? bearingDeg(input.here.lat, input.here.lon, s.lat, s.lon) : null;
    const distance = input.here && s.lat != null && s.lon != null ? formatDistance(distanceM(input.here.lat, input.here.lon, s.lat, s.lon)) : null;
    const bedding = s.bedding && windMph >= 2 && angleDiff(scentToDeg, ({ N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 } as const)[s.bedding]) < 60;
    const text =
      fit === 'bad'
        ? `${compass8(from)} wind blows your scent toward where deer come from.${s.winds.length ? ` Best on ${s.winds.join('/')}.` : ''}`
        : bedding
          ? 'Wind works, but your scent drifts toward the bedding area.'
          : fit === 'ok'
            ? s.kind === 'blind'
              ? 'A blind holds your scent — shut the downwind windows and shoot from the crosswind side.'
              : `${compass8(from)} wind quarters across — hunt it with care on your downwind side.`
            : fit === 'unknown'
              ? 'Set which way this stand faces (Account → Stands & blinds) so I can grade the wind.'
              : s.facing
                ? `Faces ${s.facing}: scent goes behind you.`
                : 'Good wind.';
    return {
      stand: s,
      ok: fit !== 'bad' && !bedding,
      bearing,
      distance,
      text,
    };
  });

  const fromTxt = compass(from);
  const toTxt = compass(scentToDeg);
  const headline =
    driver === 'thermals'
      ? `Light air (${Math.round(windMph)} mph from the ${fromTxt}). ${thermal === 'falling' ? 'Your scent is sinking downhill.' : thermal === 'rising' ? 'Your scent is rising uphill.' : 'Your scent is swirling.'}`
      : `Wind from the ${fromTxt} at ${Math.round(windMph)} mph${gust - windMph > 6 ? `, gusts ${Math.round(gust)}` : ''}. Your scent drifts ${toTxt}.`;
  return {
    scentToDeg,
    coneHalf,
    driver,
    thermal,
    thermalText: THERMAL_TEXT[thermal],
    steady,
    faceDeg: from,
    headline,
    turn,
    approach: `Walk in from the ${toTxt} with the wind in your face, and keep the deer's side of the property (${fromTxt}) unwalked. Never cross where deer will travel upwind of you.`,
    tips,
    stands: stands.sort((a, b) => Number(b.ok) - Number(a.ok)),
  };
}

// ------------------------------------------------------------------ tips, tricks and laws

export interface ScentTip {
  topic: 'home' | 'travel' | 'stand' | 'wind' | 'gear';
  text: string;
}

export const SCENT_TOPICS: Record<ScentTip['topic'], string> = {
  home: 'At home',
  travel: 'Getting there',
  stand: 'On stand',
  wind: 'Reading the wind',
  gear: 'Gear & products',
};

export const SCENT_TIPS: ScentTip[] = [
  { topic: 'home', text: 'Wash hunting clothes in scent-free detergent, with no dryer sheets or fabric softener. Air-dry them outside.' },
  { topic: 'home', text: 'Store clothes in a sealed tote or bag. A handful of dry leaves, pine or cedar from your property makes them smell like the woods.' },
  { topic: 'home', text: 'Shower with scent-free soap and shampoo, and use scent-free deodorant. Skip cologne, scented lotion and smoking before a hunt.' },
  { topic: 'home', text: 'Skip garlic and strong foods the night before. What you eat comes out in your sweat and breath.' },
  { topic: 'travel', text: 'Ride in street clothes and change at the truck. Gas stations, restaurants and dogs all cling to clothing.' },
  { topic: 'travel', text: "Wear knee-high rubber boots, and don't wear them anywhere else. Leather and fabric boots leave a scent trail." },
  { topic: 'travel', text: 'Walk in slowly and carry your coat. Sweat is your biggest scent source, so dress in layers at the base of the tree.' },
  { topic: 'travel', text: "Don't brush branches or touch vegetation along the trail. Deer smell where you've been for hours." },
  { topic: 'travel', text: 'Plan a different exit if deer are in the field at dark, or have someone pick you up. Spooked deer learn your routine fast.' },
  { topic: 'stand', text: 'Spray scent eliminator on boots, pack, harness and bow after you reach the stand, not just at home.' },
  { topic: 'stand', text: 'Bring a pee bottle. Urine on the ground near the stand puts deer on alert.' },
  { topic: 'stand', text: 'Keep a cover scent that matches the area (earth, acorn, cedar, pine) on your boots or a wick. Avoid one that is out of place.' },
  { topic: 'stand', text: 'Higher stands help: 20 feet or more lets steady wind carry scent over deer. They do little in swirling wind or falling thermals.' },
  { topic: 'wind', text: 'Check the wind every 15 minutes with milkweed fluff or a powder bottle. Ground wind often differs from the forecast.' },
  { topic: 'wind', text: 'Mature bucks travel with the wind in their face or quartering, and scent-check doe groups from downwind. Expect them on your downwind side and cover it with a shooting lane.' },
  { topic: 'wind', text: 'Field edges, saddles and creek bends make wind eddy. A forecast "NW" wind may swirl to the SE right at the timber edge.' },
  { topic: 'wind', text: 'Humid, damp air carries scent farther; cold, dry air dulls it. Be extra careful on damp, still mornings.' },
  { topic: 'wind', text: "Don't hunt a stand on the wrong wind, even once. A mature buck that smells you can avoid the area for weeks." },
  { topic: 'gear', text: 'Carbon and ozone clothing or devices reduce odor but never remove it. Play the wind first; products are a backup.' },
  { topic: 'gear', text: 'Wear a scent-free face mask and gloves. Breath and hands carry a lot of scent.' },
];

export interface ScentLaw {
  text: string;
  source?: { title: string; url: string };
}

const GENERAL_LAWS: ScentLaw[] = [
  { text: 'Natural deer urine lures are banned in a growing number of states because of chronic wasting disease (CWD). Synthetic scents are allowed almost everywhere. Check your state before buying.' },
  { text: 'Scent eliminators, cover scents, ozone devices and wind checkers are legal everywhere.' },
  { text: 'Baiting and feeding rules differ a lot by state and by CWD zone. Many states ban both in CWD areas, and carcass-transport limits apply when you leave one.' },
];

const STATE_LAWS: Record<string, ScentLaw[]> = {
  TN: [
    {
      text: 'Tennessee is reported to ban scents and lures made with natural deer urine or other deer fluids (since 2019) because of CWD. Use synthetic scents, and confirm in the TWRA hunting guide.',
      source: { title: 'Grandview Outdoors', url: 'https://www.grandviewoutdoors.com/whitetail-deer/are-state-agencies-over-stepping-their-bounds-by-regulating-deer-urine-products' },
    },
    {
      text: 'Hunting deer over bait is now legal on private land in Tennessee with a Deer Bait Privilege License ($50 residents), but never on WMAs, in the CWD Management Zone, or in CWD-positive counties. Bait must be scattered, not piled.',
      source: { title: 'TWRA: Deer Bait Privilege License', url: 'https://www.tn.gov/twra/news/2026/7/15/new-deer-bait-privilege-license-available-july-22.html' },
    },
    {
      text: "Without that license, you can't take a deer within 250 yards of a bait site. Scented sprays, powders and salt blocks don't count as bait.",
      source: { title: 'Tennessee hunting regulations', url: 'https://www.eregulations.com/tennessee/hunting/deer-baiting-and-wildlife-feeding' },
    },
    { text: 'CWD counties have extra rules on feeding and carcass transport.', source: { title: 'TWRA: Hunting with CWD', url: 'https://www.tn.gov/twra/hunting/cwd/regulations-and-hunting-with-cwd.html' } },
  ],
};

// States reported to ban natural deer urine / deer-derived lures (secondary sources; confirm).
const URINE_SRC = {
  CS: { title: 'Carolina Sportsman', url: 'https://www.carolinasportsman.com/hunting/deer-hunting/will-nc-ban-deer-urine-products/' },
  RT: { title: 'Realtree: 6 things to know about CWD', url: 'https://realtree.com/brow-tines-and-backstrap/6-things-hunters-have-to-know-about-chronic-wasting-disease' },
  BDN: { title: 'Bangor Daily News (2026)', url: 'https://www.bangordailynews.com/2026/09/30/outdoors/outdoors-contributors/should-maine-ban-deer-urine-lures-for-hunting-joam40zk0w/' },
};
const URINE_BAN: Record<string, ScentLaw['source']> = {
  AZ: URINE_SRC.RT, AR: URINE_SRC.RT, ID: URINE_SRC.RT, NM: URINE_SRC.RT, SC: URINE_SRC.RT, VA: URINE_SRC.RT,
  VT: URINE_SRC.BDN, CT: URINE_SRC.BDN, RI: URINE_SRC.BDN, MA: URINE_SRC.BDN,
};

export function scentLaws(state: string | null, name?: string | null): ScentLaw[] {
  const code = state?.toUpperCase() ?? null;
  const out: ScentLaw[] = [...(code ? STATE_LAWS[code] ?? [] : [])];
  if (code && URINE_BAN[code])
    out.push({ text: `${name ?? code} is reported to ban natural deer urine and other deer-derived scents because of CWD. Use synthetic scents, and confirm in the state's hunting guide.`, source: URINE_BAN[code] });
  if (code === 'MS')
    out.push({ text: 'Mississippi is reported to allow deer urine products only if they carry Archery Trade Association (ATA) certification. Check MDWFP rules.', source: URINE_SRC.BDN });
  if (code && !STATE_LAWS[code])
    out.push({ text: `Check ${name ?? code}'s rules on baiting, feeding, scents and electronic calls, and any CWD zones, before the season. They vary by county or zone in many states.` });
  return [...out, ...GENERAL_LAWS];
}


/**
 * Scent cone for drawing on a map: direction, spread and reach. Reach grows with wind speed
 * (scent carries farther in a steady breeze) and is shorter in light, swirling air.
 */
export function scentCone(windFromDeg: number, windMph: number, gustMph: number | null): { bearing: number; half: number; meters: number } {
  const gust = gustMph ?? windMph;
  const steady = windMph >= 4 && gust - windMph <= 10;
  const half = windMph < 3 ? 70 : steady ? 25 : 40;
  const meters = windMph < 3 ? 90 : Math.min(400, 120 + windMph * 18);
  return { bearing: (windFromDeg + 180) % 360, half, meters };
}
