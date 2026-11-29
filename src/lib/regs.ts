// State season dates and legal hours, filled in automatically for supported states.
// Tennessee first. Dates come from TWRA's 2026-27 season announcements; always confirm
// with the current TWRA hunting guide (regulations change every year).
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
  code: 'TN';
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
// Spring turkey: archery, shotguns and muzzleloaders (shot only; no rifles).
const TURKEY: Weapon[] = [...ARCHERY, 'shotgun', 'muzzleloader'];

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

export const STATES: Record<'TN', StateRegs> = { TN };

export function suggestState(lat: number, lon: number): 'TN' | null {
  const [s, w, n, e] = TN.bbox;
  return lat >= s && lat <= n && lon >= w && lon <= e ? 'TN' : null;
}

/** Settings to apply when a state is chosen. */
export function stateSettings(code: 'TN'): Partial<UserSettings> {
  const r = STATES[code];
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

export interface OpenStatus {
  open: boolean;
  segment: SeasonSegment | null;
  /** Next segment that opens for this weapon, if closed */
  next: SeasonSegment | null;
  text: string;
}

/** Is the season open for this species and weapon on a date (YYYY-MM-DD)? Null when the state isn't supported. */
export function seasonOpen(code: 'TN' | null, species: 'deer' | 'turkey', weapon: Weapon, date: string): OpenStatus | null {
  if (!code) return null;
  const segs = STATES[code].segments.filter((s) => s.species === species && !s.youthOnly && s.weapons.includes(weapon));
  const seg = segs.find((s) => date >= s.start && date <= s.end) ?? null;
  const next = seg ? null : segs.filter((s) => s.start > date).sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const text = seg
    ? `${seg.name} season (through ${fmt(seg.end)})`
    : next
      ? `Closed for ${weaponName(weapon)}. Next: ${next.name}, ${fmt(next.start)}`
      : `Closed for ${weaponName(weapon)}. Check ${STATES[code].agency} for next season's dates.`;
  return { open: !!seg, segment: seg, next, text };
}

export function weaponName(w: Weapon): string {
  return weaponLabel(w).toLowerCase();
}
