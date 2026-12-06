// State season dates and legal hours, for every US state. Tennessee's 2026-27 dates are built
// in (from TWRA). For other states, the hunter enters their dates or looks them up with the AI
// upgrade; either way they're stored as season segments. Always confirm with the state's
// current hunting guide (regulations change every year).
import type { UserSettings } from './data/types';
import { weaponLabel, type Weapon } from './weapons';

export type { Weapon };

export interface SeasonSegment {
  species: 'deer' | 'turkey';
  name: string;
  start: string; // YYYY-MM-DD
  end: string;
  /** Weapons legal in this segment */
  weapons: Weapon[];
  youthOnly?: boolean;
  note?: string;
}

export interface StateRegs {
  code: string;
  name: string;
  agency: string;
  url: string;
  legal: { deer: [number, number]; turkey: [number, number] };
  firearm: { start: string; end: string };
  segments: SeasonSegment[];
  /** Rough bounding box, to suggest the state from a location */
  bbox: [number, number, number, number]; // south, west, north, east
}

const ARCHERY: Weapon[] = ['compound', 'recurve', 'longbow', 'crossbow'];
const ML: Weapon[] = [...ARCHERY, 'muzzleloader'];
const ALL_DEER: Weapon[] = [...ML, 'rifle', 'shotgun'];
// Spring turkey: archery and shotguns.
const TURKEY: Weapon[] = [...ARCHERY, 'shotgun'];

export const TN: StateRegs = {
  code: 'TN',
  name: 'Tennessee',
  agency: 'TWRA',
  url: 'https://www.tn.gov/twra/hunting/tennessee-hunting-seasons-summary.html',
  // Deer: 30 min before sunrise to 30 min after sunset. Turkey: 30 min before sunrise to sunset.
  legal: { deer: [30, 30], turkey: [30, 0] },
  firearm: { start: '2026-11-21', end: '2027-01-03' },
  segments: [
    { species: 'deer', name: 'Velvet archery (private land)', start: '2026-08-28', end: '2026-08-30', weapons: ARCHERY, note: 'Private land and select Unit 1 WMAs only.' },
    { species: 'deer', name: 'Archery', start: '2026-09-26', end: '2026-10-30', weapons: ARCHERY },
    { species: 'deer', name: 'Young Sportsman', start: '2026-10-31', end: '2026-11-01', weapons: ALL_DEER, youthOnly: true, note: 'Ages 6–16 only. Archery closed for adults.' },
    { species: 'deer', name: 'Archery', start: '2026-11-02', end: '2026-11-06', weapons: ARCHERY },
    { species: 'deer', name: 'Muzzleloader / archery', start: '2026-11-07', end: '2026-11-20', weapons: ML },
    { species: 'deer', name: 'Gun / muzzleloader / archery', start: '2026-11-21', end: '2027-01-03', weapons: ALL_DEER, note: 'Wear blaze orange during gun season, even when bow hunting.' },
    { species: 'deer', name: 'Young Sportsman', start: '2027-01-09', end: '2027-01-10', weapons: ALL_DEER, youthOnly: true },
    { species: 'turkey', name: 'Spring turkey: Young Sportsman', start: '2027-03-27', end: '2027-03-28', weapons: TURKEY, youthOnly: true },
    { species: 'turkey', name: 'Spring turkey', start: '2027-04-03', end: '2027-05-16', weapons: TURKEY, note: 'Bearded turkeys only; hens (including bearded hens) are illegal.' },
  ],
  bbox: [34.98, -90.31, 36.68, -81.65],
};

/** States with season dates built in. */
export const STATES: Record<string, StateRegs> = { TN };

/** Every state: name and wildlife agency. */
export const ALL_STATES: Record<string, { name: string; agency: string }> = {
  AL: { name: 'Alabama', agency: 'ADCNR' }, AK: { name: 'Alaska', agency: 'ADF&G' }, AZ: { name: 'Arizona', agency: 'AZGFD' },
  AR: { name: 'Arkansas', agency: 'AGFC' }, CA: { name: 'California', agency: 'CDFW' }, CO: { name: 'Colorado', agency: 'CPW' },
  CT: { name: 'Connecticut', agency: 'CT DEEP' }, DE: { name: 'Delaware', agency: 'DNREC' }, FL: { name: 'Florida', agency: 'FWC' },
  GA: { name: 'Georgia', agency: 'Georgia DNR' }, HI: { name: 'Hawaii', agency: 'DLNR' }, ID: { name: 'Idaho', agency: 'IDFG' },
  IL: { name: 'Illinois', agency: 'IDNR' }, IN: { name: 'Indiana', agency: 'Indiana DNR' }, IA: { name: 'Iowa', agency: 'Iowa DNR' },
  KS: { name: 'Kansas', agency: 'KDWP' }, KY: { name: 'Kentucky', agency: 'KDFWR' }, LA: { name: 'Louisiana', agency: 'LDWF' },
  ME: { name: 'Maine', agency: 'MDIFW' }, MD: { name: 'Maryland', agency: 'Maryland DNR' }, MA: { name: 'Massachusetts', agency: 'MassWildlife' },
  MI: { name: 'Michigan', agency: 'Michigan DNR' }, MN: { name: 'Minnesota', agency: 'Minnesota DNR' }, MS: { name: 'Mississippi', agency: 'MDWFP' },
  MO: { name: 'Missouri', agency: 'MDC' }, MT: { name: 'Montana', agency: 'Montana FWP' }, NE: { name: 'Nebraska', agency: 'Nebraska Game and Parks' },
  NV: { name: 'Nevada', agency: 'NDOW' }, NH: { name: 'New Hampshire', agency: 'NH Fish and Game' }, NJ: { name: 'New Jersey', agency: 'NJ Fish & Wildlife' },
  NM: { name: 'New Mexico', agency: 'NMDGF' }, NY: { name: 'New York', agency: 'NYSDEC' }, NC: { name: 'North Carolina', agency: 'NCWRC' },
  ND: { name: 'North Dakota', agency: 'NDGF' }, OH: { name: 'Ohio', agency: 'ODNR Division of Wildlife' }, OK: { name: 'Oklahoma', agency: 'ODWC' },
  OR: { name: 'Oregon', agency: 'ODFW' }, PA: { name: 'Pennsylvania', agency: 'Pennsylvania Game Commission' }, RI: { name: 'Rhode Island', agency: 'RI DEM' },
  SC: { name: 'South Carolina', agency: 'SCDNR' }, SD: { name: 'South Dakota', agency: 'SD GFP' }, TN: { name: 'Tennessee', agency: 'TWRA' },
  TX: { name: 'Texas', agency: 'TPWD' }, UT: { name: 'Utah', agency: 'Utah DWR' }, VT: { name: 'Vermont', agency: 'Vermont Fish & Wildlife' },
  VA: { name: 'Virginia', agency: 'Virginia DWR' }, WA: { name: 'Washington', agency: 'WDFW' }, WV: { name: 'West Virginia', agency: 'WVDNR' },
  WI: { name: 'Wisconsin', agency: 'Wisconsin DNR' }, WY: { name: 'Wyoming', agency: 'WGFD' },
};

export const stateLabel = (code: string | null) => (code ? ALL_STATES[code]?.name ?? code : null);

/** A search for the state's official season dates (agency pages change every year). */
export function regsLink(code: string): string {
  if (STATES[code]) return STATES[code].url;
  const st = ALL_STATES[code];
  return `https://www.google.com/search?q=${encodeURIComponent(`${st?.name ?? code} ${st?.agency ?? ''} deer and turkey season dates`)}`;
}

export function suggestState(lat: number, lon: number): string | null {
  const [s, w, n, e] = TN.bbox;
  return lat >= s && lat <= n && lon >= w && lon <= e ? 'TN' : null;
}

/** Settings to apply when a state is chosen. */
export function stateSettings(code: string): Partial<UserSettings> {
  const r = STATES[code];
  if (!r)
    // Typical legal hours; the hunter adjusts them and adds season dates.
    return { stateCode: code, legalDeerBefore: 30, legalDeerAfter: 30, legalTurkeyBefore: 30, legalTurkeyAfter: 0 };
  return {
    stateCode: code,
    legalDeerBefore: r.legal.deer[0],
    legalDeerAfter: r.legal.deer[1],
    legalTurkeyBefore: r.legal.turkey[0],
    legalTurkeyAfter: r.legal.turkey[1],
    firearmStart: r.firearm.start,
    firearmEnd: r.firearm.end,
  };
}

// ------------------------------------------------------------------ the hunter's own season dates

export type CustomKind = 'archery' | 'muzzleloader' | 'gun' | 'turkey_spring' | 'turkey_fall';

export interface CustomSeason {
  kind: CustomKind;
  start: string;
  end: string;
  /** Archery only: crossbows allowed (most states allow them now; some limit them) */
  crossbow?: boolean;
  note?: string;
}

export const CUSTOM_NAME: Record<CustomKind, string> = {
  archery: 'Archery',
  muzzleloader: 'Muzzleloader',
  gun: 'Gun (rifle & shotgun)',
  turkey_spring: 'Spring turkey',
  turkey_fall: 'Fall turkey',
};

const HAND_BOWS: Weapon[] = ['compound', 'recurve', 'longbow'];

/** Turn the hunter's season list into segments. Bows are legal in later deer seasons too. */
export function customSegments(list: CustomSeason[]): SeasonSegment[] {
  return list
    .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.start) && /^\d{4}-\d{2}-\d{2}$/.test(c.end) && c.end >= c.start)
    .map((c) => {
      const species = c.kind.startsWith('turkey') ? 'turkey' : 'deer';
      const weapons: Weapon[] =
        c.kind === 'archery' ? (c.crossbow === false ? HAND_BOWS : ARCHERY) : c.kind === 'muzzleloader' ? ML : c.kind === 'gun' ? ALL_DEER : TURKEY;
      return { species, name: CUSTOM_NAME[c.kind], start: c.start, end: c.end, weapons, note: c.note };
    });
}

/**
 * Open-season date ranges for a species (for hunting-pressure scoring): the hunter's own dates
 * if entered, else the built-in state dates. Youth-only days are left out.
 */
export function seasonWindows(code: string | null, species: 'deer' | 'turkey', custom: CustomSeason[] = []): [string, string][] {
  const own = customSegments(custom).filter((x) => x.species === species);
  const segs = own.length ? own : (code ? STATES[code]?.segments ?? [] : []).filter((x) => x.species === species && !x.youthOnly);
  return segs.map((x) => [x.start, x.end] as [string, string]).sort((a, b) => a[0].localeCompare(b[0]));
}

/** The gun-season dates (for hunting-pressure scoring) from the hunter's list. */
export function gunWindow(list: CustomSeason[]): { start: string; end: string } | null {
  const g = list.filter((c) => c.kind === 'gun' && c.start && c.end).sort((a, b) => a.start.localeCompare(b.start));
  return g.length ? { start: g[0].start, end: g[g.length - 1].end } : null;
}

export interface OpenStatus {
  open: boolean;
  segment: SeasonSegment | null;
  /** Next segment that opens for this weapon, if closed */
  next: SeasonSegment | null;
  text: string;
}

/**
 * Is the season open for this species and weapon on a date (YYYY-MM-DD)? Uses the built-in
 * dates for supported states, else the hunter's own dates. Null when no dates are known.
 */
export function seasonOpen(code: string | null, species: 'deer' | 'turkey', weapon: Weapon, date: string, custom: CustomSeason[] = []): OpenStatus | null {
  const mine = customSegments(custom);
  const all = mine.length ? mine : code && STATES[code] ? STATES[code].segments : [];
  if (!all.some((s) => s.species === species)) return null;
  const agency = code ? ALL_STATES[code]?.agency ?? 'your state' : 'your state';
  const segs = all.filter((s) => s.species === species && !s.youthOnly && s.weapons.includes(weapon));
  const seg = segs.find((s) => date >= s.start && date <= s.end) ?? null;
  const next = seg ? null : segs.filter((s) => s.start > date).sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const text = seg
    ? `${seg.name} season (through ${fmt(seg.end)})`
    : next
      ? `Closed for ${weaponName(weapon)}. Next: ${next.name}, ${fmt(next.start)}`
      : `Closed for ${weaponName(weapon)}. Check ${agency} for next season's dates.`;
  return { open: !!seg, segment: seg, next, text };
}

export function weaponName(w: Weapon): string {
  return weaponLabel(w).toLowerCase();
}

export interface SeasonLookup {
  seasons: CustomSeason[];
  legal: { deerBefore: number | null; deerAfter: number | null; turkeyBefore: number | null; turkeyAfter: number | null };
  notes: string | null;
  sources: { title: string; url: string }[];
}

/** Clean up an AI season lookup so only valid seasons, hours and links are kept. */
export function sanitizeSeasonLookup(raw: unknown): SeasonLookup {
  const r = (raw ?? {}) as Record<string, unknown>;
  const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const kinds: CustomKind[] = ['archery', 'muzzleloader', 'gun', 'turkey_spring', 'turkey_fall'];
  const seasons: CustomSeason[] = (Array.isArray(r.seasons) ? r.seasons : [])
    .map((x) => x as Record<string, unknown>)
    .flatMap((x) => {
      const kind = kinds.find((k) => k === x.kind);
      const start = date(x.start);
      const end = date(x.end);
      if (!kind || !start || !end || end < start) return [];
      return [{ kind, start, end, crossbow: typeof x.crossbow === 'boolean' ? x.crossbow : undefined, note: typeof x.note === 'string' && x.note ? x.note.slice(0, 200) : undefined }];
    })
    .slice(0, 20);
  const l = (r.legal ?? {}) as Record<string, unknown>;
  const mins = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 120 ? Math.round(v) : null);
  const sources = (Array.isArray(r.sources) ? r.sources : [])
    .map((x) => x as Record<string, unknown>)
    .filter((x) => typeof x?.url === 'string' && /^https?:\/\//.test(x.url as string))
    .slice(0, 8)
    .map((x) => ({ title: String(x.title ?? x.url).slice(0, 160), url: String(x.url).slice(0, 500) }));
  return {
    seasons,
    legal: { deerBefore: mins(l.deerBefore), deerAfter: mins(l.deerAfter), turkeyBefore: mins(l.turkeyBefore), turkeyAfter: mins(l.turkeyAfter) },
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 1000) : null,
    sources,
  };
}
