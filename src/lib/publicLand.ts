// Public land from the USGS Protected Areas Database of the United States (PAD-US 4.1):
// federal, state and local public land (national forests, WMAs, refuges, Corps land, parks)
// with its public-access status. Drawn live from the USGS map service, colored by access.
import L from 'leaflet';

export const PADUS = 'https://edits.nationalmap.gov/arcgis/rest/services/PAD-US/PAD_US_4_1/MapServer';
export const PADUS_CREDIT = 'Public land: USGS PAD-US 4.1';

export type Access = 'OA' | 'RA' | 'XA' | 'UK';
export const ACCESS: Record<Access, { label: string; color: [number, number, number]; note: string }> = {
  OA: { label: 'Open to the public', color: [46, 160, 90], note: 'Open access. Hunting still follows state seasons and that area’s rules.' },
  RA: { label: 'Restricted access', color: [230, 170, 40], note: 'Open with limits: permits, quota hunts, seasonal closures or check-in. WMAs are usually here.' },
  UK: { label: 'Access unknown', color: [120, 160, 200], note: 'Access isn’t recorded. Check with the managing agency before you go.' },
  XA: { label: 'Closed to the public', color: [150, 150, 150], note: 'No public access.' },
};

const fill = (c: [number, number, number], a: number) => [...c, a];
function dynamicLayers(): string {
  const sym = (c: [number, number, number]) => ({ type: 'esriSFS', style: 'esriSFSSolid', color: fill(c, 85), outline: { type: 'esriSLS', style: 'esriSLSSolid', color: fill(c, 235), width: 1.2 } });
  return JSON.stringify([
    {
      id: 0,
      source: { type: 'mapLayer', mapLayerId: 0 },
      // Land units only (designations overlap them), and only where the public can get in.
      definitionExpression: "Pub_Access IN ('OA','RA','UK') AND Category <> 'Designation'",
      drawingInfo: {
        renderer: {
          type: 'uniqueValue',
          field1: 'Pub_Access',
          uniqueValueInfos: (['OA', 'RA', 'UK'] as Access[]).map((k) => ({ value: k, label: ACCESS[k].label, symbol: sym(ACCESS[k].color) })),
        },
      },
    },
  ]);
}

const HALF = 20037508.342789244;

/** Tiles drawn by the PAD-US service for each map square (sharp at every zoom). */
export function publicLandLayer(pane?: string): L.TileLayer {
  const dl = encodeURIComponent(dynamicLayers());
  const ratio = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  const Layer = L.TileLayer.extend({
    getTileUrl(coords: L.Coords) {
      const size = (2 * HALF) / 2 ** coords.z;
      const minx = -HALF + coords.x * size;
      const maxy = HALF - coords.y * size;
      const bbox = `${minx},${maxy - size},${minx + size},${maxy}`;
      const px = 256 * ratio;
      return `${PADUS}/export?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=${px},${px}&dpi=${96 * ratio}&format=png32&transparent=true&dynamicLayers=${dl}&f=image`;
    },
  });
  return new (Layer as unknown as new (url: string, o: L.TileLayerOptions) => L.TileLayer)('', { minZoom: 7, maxZoom: 20, opacity: 0.95, attribution: PADUS_CREDIT, zIndex: 5, ...(pane ? { pane } : {}) });
}

export interface PublicUnit {
  name: string;
  manager: string;
  managerType: string;
  designation: string;
  access: Access;
  acres: number | null;
}

const MANAGER_TYPE: Record<string, string> = { FED: 'Federal', STAT: 'State', LOC: 'Local', DIST: 'Regional district', TRIB: 'Tribal', NGO: 'Nonprofit', PVT: 'Private', JNT: 'Joint', UNK: 'Unknown', TERR: 'Territorial' };

/** The public land unit(s) at a point, largest first. */
export async function publicLandAt(lat: number, lon: number, signal?: AbortSignal): Promise<PublicUnit[]> {
  const q = new URLSearchParams({
    geometry: `${lon},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    where: "Category <> 'Designation'",
    outFields: 'Unit_Nm,Loc_Nm,Mang_Name,Loc_Mang,Mang_Type,Des_Tp,Loc_Ds,Pub_Access,GIS_Acres',
    returnGeometry: 'false',
    f: 'json',
  });
  const res = await fetch(`${PADUS}/0/query?${q}`, { signal });
  if (!res.ok) throw new Error('Public land lookup failed');
  const data = (await res.json()) as { features?: { attributes: Record<string, string | number | null> }[]; error?: unknown };
  if (data.error) throw new Error('Public land lookup failed');
  const units = (data.features ?? []).map(({ attributes: a }) => ({
    name: String(a.Loc_Nm || a.Unit_Nm || 'Public land'),
    manager: String(a.Loc_Mang || a.Mang_Name || ''),
    managerType: MANAGER_TYPE[String(a.Mang_Type)] ?? '',
    designation: String(a.Loc_Ds || a.Des_Tp || ''),
    access: (['OA', 'RA', 'XA', 'UK'].includes(String(a.Pub_Access)) ? a.Pub_Access : 'UK') as Access,
    acres: typeof a.GIS_Acres === 'number' ? a.GIS_Acres : null,
  }));
  // Same unit can come back more than once (split parcels); keep the first of each name.
  const seen = new Set<string>();
  return units
    .sort((x, y) => (y.acres ?? 0) - (x.acres ?? 0))
    .filter((u) => (seen.has(u.name) ? false : (seen.add(u.name), true)));
}
