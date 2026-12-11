// A small, dependency-free heat-map layer for Leaflet. Paints weighted points as a warm
// density cloud (green = light sign, red = a hot zone) so a scouted property reads as areas
// to hunt instead of a pile of individual icons. Rebuilt on pan/zoom; hidden during zoom.
import L from 'leaflet';

export interface HeatPoint {
  lat: number;
  lon: number;
  /** Relative strength of the sign here (see markWeight). */
  weight: number;
}

interface HeatOptions {
  /** Core radius in px at refZoom; grows/shrinks with zoom so a zone keeps its ground size. */
  radius: number;
  /** Softest point still drawn (0–1), so a lone find is visible. */
  minOpacity: number;
  /** Zoom the radius is tuned for. */
  refZoom: number;
  /** Fix the top of the scale; null = scale to the strongest point on screen. */
  max: number | null;
  gradient: Record<number, string>;
}

// Light activity → hot zone. Transparent at the bottom so the map shows through.
const DEFAULT_GRADIENT: Record<number, string> = {
  0.0: 'rgba(74,222,128,0)',
  0.2: 'rgba(74,222,128,0.65)',
  0.45: 'rgba(250,204,21,0.8)',
  0.7: 'rgba(251,146,60,0.88)',
  1.0: 'rgba(239,68,68,0.95)',
};

/** 256-step lookup table (RGBA) from the gradient stops. */
function buildRamp(grad: Record<number, string>): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const stop of Object.keys(grad)) g.addColorStop(Number(stop), grad[Number(stop)]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1, 256);
  return ctx.getImageData(0, 0, 1, 256).data;
}

/** A soft circular stamp: solid to `r`, fading out over `blur`. */
function brush(r: number, blur: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const r2 = r + blur;
  c.width = c.height = r2 * 2;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(r2, r2, r, r2, r2, r2);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, r2 * 2, r2 * 2);
  return c;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const HeatLayerClass = (L.Layer as any).extend({
  initialize(this: any, points: HeatPoint[], options: Partial<HeatOptions>) {
    this._points = points;
    this.options = { radius: 26, minOpacity: 0.32, refZoom: 16, max: null, gradient: DEFAULT_GRADIENT, ...options };
  },
  onAdd(this: any, map: L.Map) {
    this._map = map;
    if (!this._canvas) {
      this._canvas = L.DomUtil.create('canvas', 'leaflet-heat-layer leaflet-layer leaflet-zoom-hide');
      this._ctx = this._canvas.getContext('2d');
      this._ramp = buildRamp(this.options.gradient);
    }
    map.getPanes().overlayPane.appendChild(this._canvas);
    map.on('moveend', this._reset, this);
    map.on('resize', this._reset, this);
    this._reset();
    return this;
  },
  onRemove(this: any, map: L.Map) {
    if (this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
    map.off('moveend', this._reset, this);
    map.off('resize', this._reset, this);
    return this;
  },
  setData(this: any, points: HeatPoint[]) {
    this._points = points;
    if (this._map) this._reset();
    return this;
  },
  _reset(this: any) {
    const map = this._map as L.Map;
    L.DomUtil.setPosition(this._canvas, map.containerPointToLayerPoint([0, 0]));
    const size = map.getSize();
    this._canvas.width = size.x;
    this._canvas.height = size.y;
    this._draw();
  },
  _draw(this: any) {
    const map = this._map as L.Map | undefined;
    if (!map) return;
    const ctx = this._ctx as CanvasRenderingContext2D;
    const size = map.getSize();
    ctx.clearRect(0, 0, size.x, size.y);
    const pts = this._points as HeatPoint[];
    if (!pts.length) return;

    const scale = Math.pow(2, map.getZoom() - this.options.refZoom);
    const radius = Math.max(8, Math.min(90, this.options.radius * scale));
    const blur = Math.max(6, radius * 0.7);
    const r2 = radius + blur;
    const stamp = brush(radius, blur);
    const max = this.options.max ?? Math.max(1, ...pts.map((p) => p.weight));
    const minOp = this.options.minOpacity;

    // Stack soft black stamps; overlapping sign builds up alpha (= intensity).
    for (const p of pts) {
      const cp = map.latLngToContainerPoint([p.lat, p.lon]);
      if (cp.x < -r2 || cp.y < -r2 || cp.x > size.x + r2 || cp.y > size.y + r2) continue;
      ctx.globalAlpha = Math.min(1, Math.max(minOp, p.weight / max));
      ctx.drawImage(stamp, cp.x - r2, cp.y - r2);
    }
    ctx.globalAlpha = 1;

    // Recolor by accumulated alpha.
    const img = ctx.getImageData(0, 0, size.x, size.y);
    const data = img.data;
    const ramp = this._ramp as Uint8ClampedArray;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const j = a * 4;
      data[i] = ramp[j];
      data[i + 1] = ramp[j + 1];
      data[i + 2] = ramp[j + 2];
      data[i + 3] = ramp[j + 3];
    }
    ctx.putImageData(img, 0, 0);
  },
});
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface HeatLayer extends L.Layer {
  setData(points: HeatPoint[]): this;
}

export const heatLayer = (points: HeatPoint[], options: Partial<HeatOptions> = {}): HeatLayer =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  new (HeatLayerClass as any)(points, options);
