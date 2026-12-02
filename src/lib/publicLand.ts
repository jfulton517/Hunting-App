// Public hunting land from the USGS Protected Areas Database of the United States (PAD-US 4.1).
// PAD-US has no "hunting allowed" field, so land is sorted by who manages it and what it is:
//   • WMA / state hunting land: state wildlife-agency lands named as wildlife management areas,
//     game lands, wildlife areas or public hunting areas (any manager using those names too)
//   • Open to hunting: national forests, national grasslands and BLM land (hunting allowed under
//     state law by default, except developed sites and posted closures)
//   • Check rules: refuges, Corps of Engineers, TVA, military, Bureau of Reclamation and state
//     forests/lands, where hunting is allowed only on some areas or by permit
// Not shown: national and state parks, city/county parks, nonprofit preserves, private land
// under easements, and anything closed to the public. Only land the public owns ("Fee") is drawn,
// so private inholdings inside national-forest boundaries aren't colored.


export type HuntClass = 'wma' | 'open' | 'check' | 'nohunt' | 'private';

export const HUNT_CLASS: Record<HuntClass, { label: string; color: [number, number, number]; note: string }> = {
  wma: {
    label: 'WMA / state hunting land',
    color: [52, 199, 89],
    note: 'Public hunting area managed for wildlife. Seasons, permits, quota hunts and area rules apply, so check this WMA’s regulations before you go.',
  },
  open: {
    label: 'Open to hunting (national forest / BLM)',
    color: [150, 190, 70],
    note: 'Hunting is allowed under your state’s seasons and license, except near campgrounds, buildings and other developed sites, and any posted closures.',
  },
  check: {
    label: 'Some areas only (check rules)',
    color: [230, 170, 40],
    note: 'Public land where hunting is allowed only on certain units, seasons or by permit (refuges, Corps of Engineers and TVA land, military bases, state forests). Confirm with the managing office first.',
  },
  nohunt: {
    label: 'Public land, no hunting',
    color: [150, 150, 150],
    note: 'Parks, preserves and similar land are generally closed to hunting.',
  },
  private: {
    label: 'Not public hunting land',
    color: [150, 150, 150],
    note: 'Private land (including conservation easements) or closed to the public. Hunt only with the owner’s permission.',
  },
};

// ---------------------------------------------------------------- classification (map + taps)

// Name words that mark WMA-type hunting land, and words that mean it isn't (a "Game Refuge" or
// "Wildlife Sanctuary" is usually closed to hunting). Kept short: the whole filter travels in each
// map-tile URL, and the USGS server rejects URLs much over 10 KB.
const WMA_WORDS = ['WILDLIFE', 'WMA', 'GAME LAND', 'GAME AREA', 'GAME MANAGEMENT', 'HUNTING', 'WATERFOWL'];
const NOT_WORDS = ['REFUGE', 'SANCTUARY', 'PRESERVE', 'HATCHERY'];
const likeAny = (field: string) => `(${WMA_WORDS.map((w) => `UPPER(${field}) LIKE '%${w}%'`).join(' OR ')})`;
const likeNone = (field: string, words = NOT_WORDS) => words.map((w) => `UPPER(${field}) NOT LIKE '%${w}%'`).join(' AND ');
/** Refuges are often hunted (check rules); preserves and sanctuaries generally aren't. */
const NOT_CHECK_WORDS = ['SANCTUARY', 'PRESERVE'];
// Tennessee is drawn from TWRA's own hunting-lands map instead (twraLands.ts).
const BASE = "Category = 'Fee' AND Pub_Access IN ('OA','RA','UK') AND State_Nm <> 'TN'";
const NOT_PARKS = "Mang_Type NOT IN ('NGO','PVT') AND Mang_Name NOT IN ('NPS','SPR','CITY','CNTY')";

/** WMA-type land (by manager and name), regardless of access. */
const WMA_COND = `(${NOT_PARKS} AND Mang_Name <> 'FWS' AND ${likeNone('Loc_Nm')} AND ((Mang_Name = 'SFW' AND (${likeAny('Loc_Ds')} OR Loc_Ds IN ('SCA','State Conservation Area','Conservation Area'))) OR ${likeAny('Loc_Nm')}))`;

/** SQL for each hunting class, used to draw the map. Each piece of land is in only one class. */
export const CLASS_SQL: Record<'wma' | 'open' | 'check', string> = {
  wma: `${BASE} AND ${WMA_COND}`,
  open: `${BASE} AND Mang_Name IN ('USFS','BLM') AND Des_Tp NOT IN ('NP','NM') AND NOT ${WMA_COND}`,
  check: `${BASE} AND ${likeNone('Loc_Nm', NOT_CHECK_WORDS)} AND (Mang_Name IN ('FWS','USACE','TVA','DOD','USBR','SDNR','SDC','SLB','OTHS') OR (Mang_Name = 'SFW' AND NOT (UPPER(Loc_Ds) LIKE '%FISH%' OR UPPER(Loc_Ds) LIKE '%HATCHERY%' OR UPPER(Loc_Ds) LIKE '%ACCESS%'))) AND Des_Tp NOT IN ('NP','SP','LP','SHCA','HCA','REA','FACY') AND NOT ${WMA_COND}`,
};

export interface PadAttrs {
  Category?: string | null;
  Pub_Access?: string | null;
  Mang_Name?: string | null;
  Mang_Type?: string | null;
  Des_Tp?: string | null;
  Loc_Ds?: string | null;
  Loc_Nm?: string | null;
  Unit_Nm?: string | null;
}

const hasWmaWord = (s?: string | null) => !!s && WMA_WORDS.some((w) => s.toUpperCase().includes(w));
const hasNotWord = (s?: string | null) => !!s && NOT_WORDS.some((w) => s.toUpperCase().includes(w));

/** The same rules as CLASS_SQL, for a tapped unit (first match wins, like the map's drawing order). */
export function classify(a: PadAttrs): HuntClass {
  const access = a.Pub_Access ?? 'UK';
  if (a.Category !== 'Fee' || access === 'XA' || a.Mang_Type === 'PVT') return 'private';
  const ds = a.Loc_Ds ?? '';
  const parkish = a.Mang_Type === 'NGO' || ['NPS', 'SPR', 'CITY', 'CNTY'].includes(a.Mang_Name ?? '');
  const wmaNamed = (a.Mang_Name === 'SFW' && (hasWmaWord(ds) || ['SCA', 'State Conservation Area', 'Conservation Area'].includes(ds))) || hasWmaWord(a.Loc_Nm);
  if (!parkish && a.Mang_Name !== 'FWS' && !hasNotWord(a.Loc_Nm) && wmaNamed) return 'wma';
  if (['USFS', 'BLM'].includes(a.Mang_Name ?? '') && !['NP', 'NM'].includes(a.Des_Tp ?? '')) return 'open';
  const sfwOther = a.Mang_Name === 'SFW' && !/FISH|HATCHERY|ACCESS/i.test(ds);
  if (!(a.Loc_Nm && NOT_CHECK_WORDS.some((w) => a.Loc_Nm!.toUpperCase().includes(w))) && (['FWS', 'USACE', 'TVA', 'DOD', 'USBR', 'SDNR', 'SDC', 'SLB', 'OTHS'].includes(a.Mang_Name ?? '') || sfwOther) && !['NP', 'SP', 'LP', 'SHCA', 'HCA', 'REA', 'FACY'].includes(a.Des_Tp ?? '')) return 'check';
  return 'nohunt';
}

// ---------------------------------------------------------------- map loading thresholds

/** Below this zoom, public land isn't loaded (too much to draw). */
export const MIN_ZOOM = 7;

/** Smallest parcel worth drawing at each zoom (acres). */
export function minAcres(zoom: number): number {
  if (zoom >= 11) return 0;
  if (zoom >= 10) return 40;
  if (zoom >= 9) return 200;
  if (zoom >= 8) return 800;
  return 2000;
}

