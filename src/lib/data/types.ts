import type { Habitat, ManagerRole } from '../landManagement';
import type { DateOrder } from '../cameraBrands';
// Records saved per user (in Supabase when signed in, or on the device otherwise).
import type { Compass8 } from '../weather';
import type { AreaStats } from '../area';
import type { CustomSeason } from '../regs';
import { normalizeWeapon, type Weapon } from '../weapons';

export type Table = 'places' | 'stands' | 'cameras' | 'deer' | 'sightings' | 'hunts' | 'tracks' | 'marks';

interface Base {
  id: string;
  created_at?: string;
  /** Owner (set by the server). Rows on a place shared with you can belong to a partner. */
  user_id?: string;
}

/** A saved hunting location (farm, lease, public land unit). */
export interface SavedPlace extends Base {
  name: string;
  lat: number;
  lon: number;
  is_primary: boolean;
  /** Public land gets more (weekend) hunting pressure than private */
  land?: 'public' | 'private' | null;
  /** Public harvest data for the county/unit around this place */
  area?: AreaStats | null;
  /** You own it or lease it and help manage the land: unlocks the land management coach */
  manager?: ManagerRole | null;
  acres?: number | null;
  habitat?: Habitat[] | null;
}

export interface Stand extends Base {
  place_id: string | null;
  name: string;
  lat: number | null;
  lon: number | null;
  /** Direction the hunter looks from this stand (toward where deer come from) */
  facing?: Compass8 | null;
  /** Wind directions (FROM) this stand can be hunted on, worked out from `facing` */
  winds: Compass8[];
  /** Main food near the stand, weighted by season */
  food?: FoodType | null;
  /** Lay of the land, for thermals */
  terrain?: Terrain | null;
  /** Direction from the stand to where deer bed */
  bedding?: Compass8 | null;
  /** Direction you walk in from */
  access?: Compass8 | null;
  /** Coarse type, kept for icons/gear/turkey logic: open = stand/saddle/open sit, enclosed = blind */
  kind: 'stand' | 'blind';
  /**
   * How the setup sits in the woods, which changes how your scent behaves on the wind:
   * elevated + open (tree stand, saddle), elevated + enclosed (box blind),
   * ground + enclosed (pop-up/ground blind), ground + open (open sit).
   * Optional for back-compat; falls back to `kind` (stand → tree, blind → ground).
   */
  structure?: StandStructure | null;
  /**
   * True when you can shoot any direction from this setup (a saddle, a box blind with windows all
   * around). The wind is never "wrong" — instead the coach suggests which way to set up for it.
   */
  all_around?: boolean | null;
  notes: string;
}

export type StandStructure = 'tree' | 'saddle' | 'box' | 'ground' | 'open';

export interface Camera extends Base {
  place_id: string | null;
  /** The stand or blind this camera watches (so recommendations know where to sit) */
  stand_id?: string | null;
  name: string;
  lat: number | null;
  lon: number | null;
  notes: string;
  /** Camera brand (see cameraBrands.ts): where its date strip is and how it writes dates */
  brand?: string | null;
  /** How this camera prints dates, when it differs from the brand's usual format */
  date_order?: DateOrder | null;
}

export type FoodType = 'acorns' | 'ag_standing' | 'ag_cut' | 'food_plot' | 'browse' | 'water' | 'none';
export type Terrain = 'ridge' | 'hillside' | 'bottom' | 'flat';

export type AgeClass = 'young' | 'mid-age' | 'mature' | 'unknown';

export interface Deer extends Base {
  name: string;
  /** Named deer are bucks or does; named turkeys are gobblers ('tom') */
  sex: 'buck' | 'doe' | 'tom';
  /** Turkey: beard length and longest spur, inches */
  beard_in?: number | null;
  spur_in?: number | null;
  description: string;
  points: number | null;
  age_class: AgeClass;
  /** Estimated age in years (1.5, 2.5, 3.5…); more precise than age_class */
  age_years?: number | null;
  is_target: boolean;
  status: 'active' | 'harvested' | 'gone';
  reference_sighting_id: string | null;
}

export type AnimalKind = 'buck' | 'doe' | 'fawn' | 'turkey' | 'tom' | 'jake' | 'hen' | 'poult' | 'other' | 'none' | 'unknown';

/** What Claude saw in a trail-cam photo (suggestions only; the user confirms). */
export interface AiResult {
  primary_kind: Exclude<AnimalKind, 'unknown'>;
  deer_count: number;
  buck_description: string;
  points_estimate: number | null;
  age_class: AgeClass;
  /** Estimated age in years from body shape (1.5–6.5) */
  age_estimate_years?: number | null;
  match_deer_id: string | null;
  match_confidence: 'high' | 'medium' | 'low' | 'none';
  match_reasoning: string;
  is_new_buck: boolean;
  stamp_datetime: string | null; // ISO local "YYYY-MM-DDTHH:MM" read from the photo's info strip
  stamp_temperature_f: number | null;
  summary: string;
  model?: string;
}

/** Weather & sky conditions at the moment of a sighting (filled in automatically). */
export interface SightingConditions {
  tempF: number;
  tempChange24h: number;
  windMph: number;
  windDirDeg: number;
  pressureHpa: number;
  pressureTrend3h: number; // hPa over prior 3h
  cloudCover: number;
  moonIllumination: number;
  minutesFromSunrise: number;
  minutesFromSunset: number;
}

export interface Sighting extends Base {
  camera_id: string | null;
  deer_id: string | null;
  taken_at: string; // ISO timestamp
  time_source: 'exif' | 'stamp' | 'filename' | 'file' | 'manual';
  photo_path: string | null;
  /** Fingerprint of the original file, used to skip duplicate uploads */
  photo_hash?: string | null;
  /** Perceptual fingerprint (what the picture looks like), used to find re-saved copies */
  photo_phash?: string | null;
  kind: AnimalKind;
  status: 'pending' | 'confirmed';
  ai: AiResult | null;
  weather: SightingConditions | null;
  notes: string;
}

/** AI photo identification level: free (off) by default; Basic and Pro are paid upgrades. */
export type AiTier = 'off' | 'basic' | 'pro';

export interface UserSettings {
  species: 'deer' | 'turkey';
  weeks: number;
  rutPeak: string | null; // "MM-DD"
  aiTier: AiTier;
  /** Legal shooting time: minutes before sunrise / after sunset (negative = before sunset) */
  legalDeerBefore: number;
  legalDeerAfter: number;
  legalTurkeyBefore: number;
  legalTurkeyAfter: number;
  /** Firearm (gun) season for deer, "YYYY-MM-DD": brings hunting pressure */
  firearmStart: string | null;
  firearmEnd: string | null;
  /** Public land gets heavier, weekend-driven pressure */
  publicLand: boolean;
  herdDensity: 'low' | 'medium' | 'high' | null;
  buckDoeRatio: 'balanced' | 'doe_heavy' | 'buck_heavy' | null;
  /** Local peak spring gobbling "MM-DD" (overrides the latitude estimate) */
  gobblePeak: string | null;
  /** Where turkeys roost from your usual setup */
  roostDir: Compass8 | null;
  roostYards: number | null;
  /** Youngest buck worth targeting, in years */
  matureAge: number;
  /** State whose season dates and legal hours are filled in automatically */
  stateCode: string | null;
  /** The hunter's own season dates (used for states without built-in dates, or to override them) */
  customSeasons: CustomSeason[];
  /** How you hunt — used to tailor rankings, calling plans and tips */
  deerWeapon: DeerWeapon;
  turkeyWeapon: TurkeyWeapon;
  deerMethods: DeerMethod[];
  turkeyMethods: TurkeyMethod[];
  callingSkill: 'beginner' | 'intermediate' | 'advanced';
  scentControl: 'basic' | 'thorough';
  /** Longest shot you'll take, yards */
  maxShotYards: number;
  /** Push alerts */
  alertNightBefore: boolean;
  alertDaylightBuck: boolean;
  /** Auto-notify a couple of days before a strong hunting day comes up this week. */
  alertGoodDay: boolean;
  /** Local time for the night-before alert, "HH:MM" */
  alertTime: string;
  /** People you share hunt days with. Stored on-device/synced; never sent out by us. */
  huntingContacts: { name: string; phone?: string; email?: string }[];
  /** Publish a private calendar feed of the good days for your crew to subscribe to. */
  inviteFeed: boolean;
  /** Auto-email your crew the week's good days (needs an email provider key on the server). */
  inviteEmailWeekly: boolean;
  /** Hard-to-guess token for the calendar-feed and RSVP links. Set the first time sharing is turned on. */
  shareToken?: string;
}

export type DeerWeapon = Weapon;
/** Turkey: bows, crossbows and shotguns. */
export type TurkeyWeapon = Exclude<Weapon, 'rifle' | 'muzzleloader'>;
export type DeerMethod = 'rattle' | 'grunt' | 'decoy' | 'scent' | 'mock_scrape';
export type TurkeyMethod = 'box' | 'slate' | 'mouth' | 'locator' | 'decoy' | 'blind' | 'run_gun';

export const DEFAULT_SETTINGS: UserSettings = {
  species: 'deer',
  weeks: 6,
  rutPeak: null,
  aiTier: 'off',
  legalDeerBefore: 30,
  legalDeerAfter: 30,
  legalTurkeyBefore: 30,
  legalTurkeyAfter: 0,
  firearmStart: null,
  firearmEnd: null,
  publicLand: false,
  herdDensity: null,
  buckDoeRatio: null,
  gobblePeak: null,
  roostDir: null,
  roostYards: null,
  matureAge: 3.5,
  stateCode: null,
  customSeasons: [],
  deerWeapon: 'compound',
  turkeyWeapon: 'compound',
  deerMethods: ['rattle', 'grunt', 'decoy'],
  turkeyMethods: ['box', 'slate', 'decoy', 'blind'],
  callingSkill: 'intermediate',
  scentControl: 'thorough',
  maxShotYards: 30,
  alertNightBefore: false,
  alertDaylightBuck: false,
  alertGoodDay: false,
  alertTime: '19:30',
  huntingContacts: [],
  inviteFeed: false,
  inviteEmailWeekly: false,
};

export type HuntEventKind = 'saw_buck' | 'saw_doe' | 'saw_target' | 'buck_hung_up' | 'heard_gobble' | 'saw_turkey' | 'called' | 'bumped' | 'moved' | 'shot' | 'harvest';

export interface HuntEvent {
  t: number; // epoch ms
  kind: HuntEventKind;
  standId?: string | null;
  /** Compass direction a sound came from (e.g. which way a shot was heard). */
  dir?: Compass8 | null;
  note?: string;
}

/** One trip to the woods, logged by the hunting coach. */
/** Animals seen during a hunt. Deer hunts use bucks/does/fawns; turkey hunts use toms/hens. */
export interface HuntTally {
  bucks?: number;
  does?: number;
  fawns?: number;
  toms?: number;
  hens?: number;
}

export type HuntOutcome = 'none' | 'buck' | 'doe' | 'tom' | 'hen' | 'missed';

export interface Hunt extends Base {
  species: 'deer' | 'turkey';
  stand_id: string | null;
  target_deer_id: string | null;
  started_at: string;
  ended_at: string | null;
  events: HuntEvent[];
  notes: string;
  /** Who hunted: empty = you (the account owner); otherwise another hunter on the property */
  hunter?: string;
  tally?: HuntTally;
  outcome?: HuntOutcome;
  /** Pictures from the hunt: storage paths, like trail-cam photos */
  photos?: string[];
}

/** Shot-recovery: one shot and the search that follows it. */
export interface Track extends Base {
  place_id: string | null;
  name: string;
  species: 'deer' | 'turkey';
  weapon: string | null;
  /** ISO time of the shot (drives how long to wait before tracking) */
  shot_at: string;
  /** What the arrow or hit site showed */
  evidence: HitEvidence | null;
  status: 'open' | 'recovered' | 'lost';
  note: string;
}

export type HitEvidence = 'lung' | 'heart' | 'liver' | 'gut' | 'muscle' | 'unknown';

/** Shot-recovery marks, and key locations on the property. */
export type MarkKind =
  | 'shooter'
  | 'hit'
  | 'arrow'
  | 'blood'
  | 'last_blood'
  | 'recovered'
  | 'scrape'
  | 'rub'
  | 'bed'
  | 'food'
  | 'trail'
  | 'crossing'
  | 'water'
  | 'parking'
  | 'roost'
  | 'gobble'
  | 'strut'
  | 'dust'
  // Scouting finds (Scout tab)
  | 'tracks'
  | 'droppings'
  | 'shed'
  | 'deer_seen'
  | 'scratching'
  | 'turkey_tracks'
  | 'turkey_droppings'
  | 'feathers'
  | 'turkey_seen'
  | 'acorns_white'
  | 'acorns_red'
  | 'soft_mast'
  | 'browse'
  | 'ag_field'
  | 'food_plot'
  | 'green_field'
  | 'thicket'
  | 'cutover'
  | 'pines'
  | 'hardwoods'
  | 'field_edge'
  | 'nesting_cover'
  | 'saddle'
  | 'bench'
  | 'ridge_point'
  // Who owns the land here (name / phone in the note)
  | 'landowner'
  | 'other';

export interface Mark extends Base {
  place_id: string | null;
  /** Set for shot-recovery marks */
  track_id: string | null;
  kind: MarkKind;
  lat: number;
  lon: number;
  /** Direction the animal ran (on the hit mark), degrees */
  bearing: number | null;
  /** Blood amount (heavy / steady / drops) or other detail */
  detail: string | null;
  note: string;
  /** When it was marked */
  t: string;
}

export interface TableRows {
  places: SavedPlace;
  stands: Stand;
  cameras: Camera;
  deer: Deer;
  sightings: Sighting;
  hunts: Hunt;
  tracks: Track;
  marks: Mark;
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // RFC4122-ish fallback for very old browsers
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Saved settings merged with defaults, upgrading older values (e.g. weapon "bow" → compound). */
export function withSettingDefaults(saved: Partial<UserSettings> | null | undefined): UserSettings {
  const s = { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
  s.deerWeapon = normalizeWeapon(s.deerWeapon, 'deer');
  s.turkeyWeapon = normalizeWeapon(s.turkeyWeapon, 'turkey') as TurkeyWeapon;
  return s;
}
