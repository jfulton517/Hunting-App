// Map layer for public hunting land: PAD-US drawn live by the USGS service, one color per hunting
// class (see publicLand.ts for how land is classified).
import L from 'leaflet';
import { CLASS_SQL, HUNT_CLASS, PADUS, PADUS_CREDIT } from './publicLand';

const fill = (c: [number, number, number], a: number) => [...c, a];
function dynamicLayers(): string {
  const sym = (c: [number, number, number], fillA: number, width: number, dashed = false) => ({
    type: 'esriSFS',
    style: 'esriSFSSolid',
    color: fill(c, fillA),
    outline: { type: 'esriSLS', style: dashed ? 'esriSLSDash' : 'esriSLSSolid', color: fill(c, 240), width },
  });
  // Drawn bottom to top, so a WMA inside a national forest or Corps project shows as a WMA.
  const layer = (id: number, sql: string, symbol: object) => ({ id, source: { type: 'mapLayer', mapLayerId: 0 }, definitionExpression: sql, drawingInfo: { renderer: { type: 'simple', symbol } } });
  return JSON.stringify([
    layer(103, CLASS_SQL.check, sym(HUNT_CLASS.check.color, 55, 1.1, true)),
    layer(102, CLASS_SQL.open, sym(HUNT_CLASS.open.color, 80, 1.2)),
    layer(101, CLASS_SQL.wma, sym(HUNT_CLASS.wma.color, 105, 1.8)),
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

