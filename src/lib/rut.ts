// Automatic rut timing: the average peak-breeding date for the hunter's state and region, from
// state wildlife agency breeding studies and published summaries. Northern ruts are steady
// (day length drives them); Southern ruts vary a lot by region, so those states are split up.
// Dates are average PEAK BREEDING (conception). Seeking & chasing comes about a week before.
import { defaultRutPeak } from './season';
import { DAY } from './time';

export type RutConfidence = 'agency' | 'published' | 'estimate';

export interface RutInfo {
  /** "MM-DD" average peak breeding */
  peak: string;
  state: string | null;
  region: string;
  source: string;
  url?: string;
  confidence: RutConfidence;
  note?: string;
}

interface Region {
  region: string;
  peak: string;
  /** Applies when this returns true (first match wins) */
  when?: (lat: number, lon: number) => boolean;
  note?: string;
}

interface StateRut {
  regions: Region[];
  source: string;
  url?: string;
  confidence: RutConfidence;
}

const PUB = 'Published state rut summaries (onX, Game & Fish, state agency pages)';

/** By state (USPS code). The first region whose test matches is used; the last has no test. */
export const RUT_TABLE: Record<string, StateRut> = {
  TN: {
    // TWRA deer biologist D. Ratajczak's average conception dates by region (Deer & Deer Hunting).
    regions: [
      { region: 'West Tennessee', peak: '11-21', when: (_la, lo) => lo < -88.0 },
      { region: 'East Tennessee', peak: '11-25', when: (_la, lo) => lo > -85.0, note: 'Mountain counties can run later, into December.' },
      { region: 'Middle Tennessee', peak: '11-17', note: 'Some counties along the Alabama line breed later (December–January).' },
    ],
    source: 'TWRA average conception dates by region (via Deer & Deer Hunting)',
    url: 'https://www.deeranddeerhunting.com/deer-scouting/deer-behavior/southern-whitetail-rut-um',
    confidence: 'agency',
  },
  AL: {
    // ADCNR rut map (deer reproduction data 1995–2019), summarized by band.
    regions: [
      { region: 'North Alabama', peak: '12-01', when: (la) => la >= 34.0 },
      { region: 'West-central Alabama', peak: '01-01', when: (la) => la >= 33.0 },
      { region: 'Central Alabama / Black Belt', peak: '01-16', when: (la) => la >= 32.0 },
      { region: 'South Alabama', peak: '02-01' },
    ],
    source: 'ADCNR rut map (summary)',
    url: 'https://www.trailprointel.com/blog/alabama-rut-prediction-2026',
    confidence: 'agency',
  },
  MS: {
    // MDWFP breeding-date map: earliest Dec 6 on the Delta, latest Feb 6 in the southeast.
    regions: [
      { region: 'Northwest Mississippi / Delta', peak: '12-10', when: (la, lo) => la >= 33.0 && lo < -89.6 },
      { region: 'Southeast Mississippi', peak: '01-25', when: (la, lo) => la < 32.0 && lo > -90.0 },
      { region: 'Central Mississippi', peak: '12-28' },
    ],
    source: 'MDWFP breeding date map',
    url: 'https://www.mdwfp.com/wildlife-hunting/private-lands-program/habitat-and-wildlife-information/understanding-white-tailed-deer-rut',
    confidence: 'agency',
  },
  AR: {
    regions: [
      { region: 'Northern Ozarks', peak: '11-15', when: (la) => la >= 35.6 },
      { region: 'River Valley & central', peak: '11-20', when: (la) => la >= 34.3 },
      { region: 'Southern Coastal Plain', peak: '12-08' },
    ],
    source: PUB,
    confidence: 'published',
  },
  TX: {
    regions: [
      { region: 'Panhandle', peak: '11-23', when: (la) => la >= 34.5 },
      { region: 'South Texas brush country', peak: '12-24', when: (la) => la < 28.5 },
      { region: 'East Texas Pineywoods', peak: '11-10', when: (_la, lo) => lo > -95.5 },
      { region: 'North-central Texas', peak: '11-15', when: (la) => la >= 32.0 },
      { region: 'Hill Country', peak: '11-08' },
    ],
    source: PUB,
    confidence: 'published',
  },
  LA: {
    regions: [
      { region: 'Northeast Louisiana', peak: '12-05', when: (la, lo) => la >= 31.5 && lo > -92.5 },
      { region: 'Southeast Louisiana (Florida Parishes)', peak: '01-10', when: (la, lo) => la < 31.0 && lo > -91.2 },
      { region: 'Louisiana', peak: '12-15', note: 'Louisiana breeding runs from October to February by area. Check the LDWF breeding map.' },
    ],
    source: PUB,
    confidence: 'estimate',
  },
  FL: {
    regions: [
      { region: 'Florida Panhandle', peak: '01-20', when: (la, lo) => la >= 30.0 && lo < -84.5 },
      { region: 'South Florida', peak: '08-20', when: (la) => la < 27.0 },
      { region: 'North & central Florida', peak: '11-25', note: 'Florida ruts vary from summer (south) to February (panhandle). Check the FWC rut map.' },
    ],
    source: PUB,
    confidence: 'estimate',
  },
  GA: { regions: [{ region: 'Georgia', peak: '11-10', note: 'Georgia ranges from late October to early December by county.' }], source: PUB, confidence: 'estimate' },
  SC: { regions: [{ region: 'South Carolina', peak: '11-01' }], source: PUB, confidence: 'published' },
  NC: { regions: [{ region: 'North Carolina', peak: '11-10' }], source: PUB, confidence: 'published' },
  KY: {
    regions: [
      { region: 'Eastern Kentucky', peak: '11-20', when: (_la, lo) => lo > -84.5 },
      { region: 'Kentucky', peak: '11-13' },
    ],
    source: PUB,
    confidence: 'published',
  },
  VA: {
    regions: [
      { region: 'Northern Virginia', peak: '11-17', when: (la) => la >= 37.8 },
      { region: 'Southern Virginia', peak: '11-22' },
    ],
    source: PUB,
    confidence: 'published',
  },
  WV: { regions: [{ region: 'West Virginia', peak: '11-15' }], source: PUB, confidence: 'estimate' },
  MD: { regions: [{ region: 'Maryland', peak: '11-15' }], source: 'Maryland DNR fetal data (via onX)', confidence: 'published' },
  DE: { regions: [{ region: 'Delaware', peak: '11-15' }], source: PUB, confidence: 'estimate' },
  PA: { regions: [{ region: 'Pennsylvania', peak: '11-15' }], source: 'Pennsylvania Game Commission: peak breeding mid-November', confidence: 'agency' },
  NJ: { regions: [{ region: 'New Jersey', peak: '11-14' }], source: PUB, confidence: 'estimate' },
  NY: { regions: [{ region: 'New York', peak: '11-16' }], source: PUB, confidence: 'published' },
  CT: { regions: [{ region: 'Connecticut', peak: '11-13' }], source: 'Connecticut fawning studies (via onX)', confidence: 'published' },
  RI: { regions: [{ region: 'Rhode Island', peak: '11-14' }], source: PUB, confidence: 'estimate' },
  MA: { regions: [{ region: 'Massachusetts', peak: '11-14' }], source: PUB, confidence: 'estimate' },
  VT: { regions: [{ region: 'Vermont', peak: '11-14' }], source: PUB, confidence: 'estimate' },
  NH: { regions: [{ region: 'New Hampshire', peak: '11-14' }], source: PUB, confidence: 'estimate' },
  ME: { regions: [{ region: 'Maine', peak: '11-14' }], source: PUB, confidence: 'estimate' },
  OH: { regions: [{ region: 'Ohio', peak: '11-10' }], source: PUB, confidence: 'published' },
  IN: {
    regions: [
      { region: 'Northern Indiana', peak: '11-17', when: (la) => la >= 40.5 },
      { region: 'Southern Indiana', peak: '11-22', when: (la) => la < 39.0 },
      { region: 'Central Indiana', peak: '11-14' },
    ],
    source: PUB,
    confidence: 'published',
  },
  IL: { regions: [{ region: 'Illinois', peak: '11-12' }], source: PUB, confidence: 'published' },
  MI: {
    regions: [
      { region: 'Upper Peninsula', peak: '11-04', when: (la) => la >= 45.8 },
      { region: 'Lower Michigan', peak: '11-12' },
    ],
    source: PUB,
    confidence: 'published',
  },
  WI: { regions: [{ region: 'Wisconsin', peak: '11-10' }], source: PUB, confidence: 'published' },
  MN: { regions: [{ region: 'Minnesota', peak: '11-10' }], source: PUB, confidence: 'published' },
  IA: {
    regions: [
      { region: 'Northern Iowa', peak: '11-12', when: (la) => la >= 42.5 },
      { region: 'Southern Iowa', peak: '11-18', when: (la) => la < 41.3 },
      { region: 'Central Iowa', peak: '11-15' },
    ],
    source: PUB,
    confidence: 'published',
  },
  MO: { regions: [{ region: 'Missouri', peak: '11-12' }], source: PUB, confidence: 'published' },
  KS: {
    regions: [
      { region: 'Northern Kansas', peak: '11-17', when: (la) => la >= 38.5 },
      { region: 'Southern Kansas', peak: '11-20' },
    ],
    source: PUB,
    confidence: 'published',
  },
  NE: { regions: [{ region: 'Nebraska', peak: '11-14' }], source: PUB, confidence: 'published' },
  OK: { regions: [{ region: 'Oklahoma', peak: '11-15' }], source: PUB, confidence: 'estimate' },
  SD: { regions: [{ region: 'South Dakota', peak: '11-12' }], source: PUB, confidence: 'estimate' },
  ND: { regions: [{ region: 'North Dakota', peak: '11-12' }], source: PUB, confidence: 'estimate' },
};

const NAME: Record<string, string> = {
  AL: 'Alabama', AR: 'Arkansas', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', IA: 'Iowa', IL: 'Illinois', IN: 'Indiana', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', MA: 'Massachusetts', MD: 'Maryland', ME: 'Maine', MI: 'Michigan', MN: 'Minnesota', MO: 'Missouri', MS: 'Mississippi', NC: 'North Carolina', ND: 'North Dakota', NE: 'Nebraska', NH: 'New Hampshire', NJ: 'New Jersey', NY: 'New York', OH: 'Ohio', OK: 'Oklahoma', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', VA: 'Virginia', VT: 'Vermont', WI: 'Wisconsin', WV: 'West Virginia',
};

/** Average peak breeding for a location. Falls back to a latitude estimate when the state isn't known. */
export function rutForLocation(lat: number, lon: number, state: string | null): RutInfo {
  const st = state ? RUT_TABLE[state.toUpperCase()] : undefined;
  if (st) {
    const r = st.regions.find((x) => !x.when || x.when(lat, lon))!;
    return { peak: r.peak, state: state!.toUpperCase(), region: r.region, source: st.source, url: st.url, confidence: st.confidence, note: r.note };
  }
  const d = defaultRutPeak(lat, 2026);
  const mmdd = `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  return {
    peak: mmdd,
    state: state ? state.toUpperCase() : null,
    region: state && NAME[state.toUpperCase()] ? NAME[state.toUpperCase()] : `Latitude ${lat.toFixed(0)}°`,
    source: 'Estimate from latitude (no regional data for this location)',
    confidence: 'estimate',
  };
}

export interface RutPhaseDates {
  key: string;
  name: string;
  start: number;
  end: number;
}

/** The rut calendar around the peak nearest `date`, using the same phase offsets as the forecast. */
export function rutCalendar(peak: string, date: number): RutPhaseDates[] {
  const [m, d] = peak.split('-').map(Number);
  const y = new Date(date).getUTCFullYear();
  const peaks = [y - 1, y, y + 1].map((yr) => Date.UTC(yr, m - 1, d, 12));
  // Use the season whose post-rut hasn't ended yet.
  const p = peaks.find((t) => t + 35 * DAY >= date) ?? peaks[2];
  const at = (n: number) => p + n * DAY;
  return [
    { key: 'prerut', name: 'Pre-rut', start: at(-30), end: at(-10) },
    { key: 'seeking', name: 'Seeking & chasing', start: at(-9), end: at(-3) },
    { key: 'peak', name: 'Peak breeding', start: at(-2), end: at(8) },
    { key: 'postrut', name: 'Post-rut', start: at(9), end: at(20) },
    { key: 'secondrut', name: 'Second rut', start: at(21), end: at(35) },
  ];
}

export const stateName = (code: string | null) => (code ? NAME[code.toUpperCase()] ?? code : null);
