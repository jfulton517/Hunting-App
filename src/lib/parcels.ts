// Property lines and parcel details.
// - Lines: Regrid's free nationwide parcel boundaries (ArcGIS Living Atlas), drawn from zoom 15 in.
// - Details: Tennessee Comptroller parcel layer (most TN counties): address, acres, land use,
//   appraisal, and a link to the official assessment record, which lists the owner. Owner names
//   themselves aren't in any free nationwide data set.
import { inTnBounds } from './twraLands';

export const PARCEL_TILES = 'https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer/tile/{z}/{y}/{x}';
export const PARCEL_MIN_ZOOM = 15;
const TN_PARCELS = 'https://tnmap.tn.gov/arcgis/rest/services/ENVIRONMENTAL/COMPTROLLER_OLG_LANDUSE/MapServer/2/query';

export interface ParcelInfo {
  address: string;
  county: string;
  acres: number | null;
  landUse: string;
  appraisal: number | null;
  /** Official assessment record (lists the owner) */
  recordUrl: string | null;
  parcelId: string;
  /** Outline as [lat, lon] rings */
  rings: [number, number][][];
  source: 'TN Comptroller';
}

const LAND_USE: [number, string][] = [
  [1, 'Home on under 5 acres'],
  [2, 'Home on 5+ acres'],
  [3, 'Duplex'],
  [4, 'Multifamily'],
  [5, 'Mobile home'],
  [6, 'Mobile home park'],
  [7, 'Resort residential'],
  [11, 'Commercial'],
  [12, 'Office'],
  [16, 'Commercial'],
  [21, 'Light industrial'],
  [22, 'Heavy industrial'],
  [31, 'Public use'],
  [32, 'Semi-public use'],
  [41, 'Utilities'],
  [53, 'Vacant land'],
  [65, 'Agricultural tract'],
  [75, 'Timber tract'],
  [82, 'Water'],
  [93, 'Road / rail right-of-way'],
  [97, 'Other improvements'],
];

export function landUseLabel(code: unknown): string {
  const n = Number(code);
  if (!Number.isFinite(n) || n <= 0 || n >= 98) return '';
  return LAND_USE.find(([max]) => n <= max)?.[1] ?? '';
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Converts one Comptroller feature to ParcelInfo. */
export function fromTnFeature(f: { attributes: Record<string, unknown>; geometry?: { rings?: number[][][] } }): ParcelInfo {
  const a = f.attributes;
  const acres = Number(a.LU_ACRES);
  const appraisal = Number(a.APPRAISAL);
  const link = str(a.LINK);
  return {
    address: titleCase(str(a.ADDRESS)),
    county: titleCase(str(a.COUNTY)),
    acres: Number.isFinite(acres) && acres > 0 ? Math.round(acres * 10) / 10 : null,
    landUse: landUseLabel(a.LU_CLASSIFICATION),
    appraisal: Number.isFinite(appraisal) && appraisal > 0 ? appraisal : null,
    recordUrl: /^https:\/\/www\.assessment\.cot\.tn\.gov\//.test(link) ? link.replace(/ /g, '%20') : null,
    parcelId: str(a.GISLINK).replace(/\s+/g, ' '),
    rings: (f.geometry?.rings ?? []).map((r) => r.map(([x, y]) => [y, x] as [number, number])),
    source: 'TN Comptroller',
  };
}

// Official county property-search sites for the TN counties the state's statewide data skips.
// These are the free public ownership records. Where we don't have a confirmed official page,
// we fall back to the state's TPAD portal, which itself routes to the county's own site.
const TPAD = 'https://assessment.cot.tn.gov/TPAD';
const COUNTY_ASSESSOR: Record<string, string> = {
  Rutherford: 'https://secured.rutherfordcountytn.gov/OFS/WP/Home',
  Davidson: 'https://www.padctn.org',
  Montgomery: 'https://mcgtn.org/assessor',
  Shelby: 'https://www.shelbycountytn.gov/68/Assessor-of-Property',
  Williamson: 'https://www.williamsoncounty-tn.gov/64',
};

/** Where to look up the owner for a spot the statewide data doesn't cover. */
export function assessorLink(county: string | null): { url: string; label: string } {
  const name = (county ?? '').replace(/\s+(County|Parish)$/i, '').trim();
  const url = name ? COUNTY_ASSESSOR[name] : undefined;
  return url ? { url, label: `${name} County property search` } : { url: TPAD, label: 'Tennessee property search' };
}

export type ParcelLookup = { kind: 'found'; parcel: ParcelInfo } | { kind: 'none'; reason: 'not-covered' | 'no-parcel' } | { kind: 'error' };

/** Parcel details at a spot, where free public data has them. */
export async function parcelAt(lat: number, lon: number, signal?: AbortSignal): Promise<ParcelLookup> {
  if (!inTnBounds(lat, lon)) return { kind: 'none', reason: 'not-covered' };
  const q = new URLSearchParams({
    geometry: `${lon},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'GISLINK,LU_ACRES,LU_CLASSIFICATION,ADDRESS,COUNTY,LINK,APPRAISAL',
    returnGeometry: 'true',
    outSR: '4326',
    geometryPrecision: '6',
    f: 'json',
  });
  try {
    const r = await fetch(`${TN_PARCELS}?${q}`, { signal });
    if (!r.ok) return { kind: 'error' };
    const d = await r.json();
    if (d.error) return { kind: 'error' };
    const f = d.features?.[0];
    // The Comptroller doesn't hold parcels for a few counties (Davidson, Rutherford, Williamson…).
    return f ? { kind: 'found', parcel: fromTnFeature(f) } : { kind: 'none', reason: 'no-parcel' };
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    return { kind: 'error' };
  }
}
