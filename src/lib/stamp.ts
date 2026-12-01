// Free, on-device reading of the date/time/temperature info strip that trail cameras print on
// each photo (Browning, Bushnell, Moultrie, SPYPOINT, Tactacam, Stealth Cam and others). The
// camera's brand says where to look and how it writes dates. Uses Tesseract OCR in the browser;
// nothing is uploaded anywhere.
import type { Band, DateOrder, StampProfile } from './cameraBrands';

export interface StampReading {
  /** Local wall-clock time printed on the photo, "YYYY-MM-DDTHH:MM" */
  local: string;
  tempF: number | null;
  text: string;
}

// Characters OCR commonly confuses with digits.
const DIGITISH: Record<string, string> = { O: '0', o: '0', D: '0', Q: '0', I: '1', l: '1', '|': '1', i: '1', Z: '2', z: '2', S: '5', s: '5', B: '8', g: '9' };

function digitsFix(s: string): string {
  // Only touch characters sitting next to digits or separators, so words stay intact.
  return s.replace(/[OoDQIl|iZzSsBg](?=[\d:/.\-])|(?<=[\d:/.\-])[OoDQIl|iZzSsBg]/g, (c) => DIGITISH[c] ?? c);
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Parse the info-strip text. Accepts US dates (M/D/YYYY, M-D-YY), ISO dates (YYYY-MM-DD),
 * 12- or 24-hour times, and °F/°C temperatures. Returns null if no plausible date+time.
 */
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function parseStamp(raw: string, now = Date.now(), order: DateOrder = 'auto'): StampReading | null {
  const text = digitsFix(raw.replace(/\s+/g, ' ').trim());

  let y: number | undefined, mo: number | undefined, d: number | undefined;
  const iso = /(20\d{2})[/.\-](\d{1,2})[/.\-](\d{1,2})/.exec(text);
  const us = /(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})(?!\d)/.exec(text);
  // Month names: "NOV 24 2026", "24 NOV 2026", "Nov 24, 2026"
  const mname = new RegExp(`\\b(${MONTHS.join('|')})[A-Z]*\\.?\\s*(\\d{1,2}),?\\s*(20\\d{2})`, 'i').exec(text);
  const dname = new RegExp(`\\b(\\d{1,2})\\s*(${MONTHS.join('|')})[A-Z]*\\.?,?\\s*(20\\d{2})`, 'i').exec(text);
  if (iso) [y, mo, d] = [+iso[1], +iso[2], +iso[3]];
  else if (mname) [y, mo, d] = [+mname[3], MONTHS.indexOf(mname[1].slice(0, 3).toUpperCase()) + 1, +mname[2]];
  else if (dname) [y, mo, d] = [+dname[3], MONTHS.indexOf(dname[2].slice(0, 3).toUpperCase()) + 1, +dname[1]];
  else if (us) {
    const a = +us[1];
    const b = +us[2];
    y = +us[3];
    if (y < 100) y += 2000;
    if (order === 'DMY') [d, mo] = [a, b];
    else {
      [mo, d] = [a, b];
      if (order !== 'MDY' && mo > 12 && d <= 12) [mo, d] = [d, mo]; // day-first stamp
    }
  }
  if (y == null || mo == null || d == null || mo < 1 || mo > 12 || d < 1 || d > 31) return null;

  // Time: the first H:MM(:SS) with optional AM/PM that isn't part of the date.
  const timeRe = /(?<![\d/.\-])(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp])?\.?\s*[Mm]?\b/g;
  let h: number | undefined, mi: number | undefined;
  for (let m; (m = timeRe.exec(text)); ) {
    let hh = +m[1];
    const mm = +m[2];
    if (mm > 59) continue;
    const ap = m[4]?.toUpperCase();
    if (ap) {
      if (hh < 1 || hh > 12) continue;
      if (ap === 'P' && hh !== 12) hh += 12;
      if (ap === 'A' && hh === 12) hh = 0;
    } else if (hh > 23) continue;
    h = hh;
    mi = mm;
    break;
  }
  if (h == null || mi == null) return null;

  // Sanity: not in the future, not before cellular trail cams existed.
  const t = Date.UTC(y, mo - 1, d, h, mi);
  if (y < 2015 || t > now + 2 * 86400000) return null;

  let tempF: number | null = null;
  const f = /(-?\d{1,3})\s*[°º*o]?\s*F\b/.exec(text);
  const c = /(-?\d{1,3})\s*[°º*o]?\s*C\b/.exec(text);
  if (f && Math.abs(+f[1]) <= 130) tempF = +f[1];
  else if (c && Math.abs(+c[1]) <= 55) tempF = Math.round((+c[1] * 9) / 5 + 32);

  return { local: `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}`, tempF, text };
}

// ------------------------------------------------------------------ OCR (browser only)

type TesseractWorker = { recognize(img: HTMLCanvasElement): Promise<{ data: { text: string } }>; terminate(): Promise<unknown> };
let workerPromise: Promise<TesseractWorker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function getWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, PSM } = await import('tesseract.js');
      const w = await createWorker('eng');
      await w.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        tessedit_char_whitelist: '0123456789/:.-°ºCFAMPamp ',
      });
      return w as unknown as TesseractWorker;
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/**
 * Crop a horizontal band, enlarge it, and make the text dark-on-light for OCR.
 * "bar" mode: text on a solid strip (flip light-on-dark). "overlay" mode: white text printed
 * straight on the picture, so keep only the brightest pixels as text.
 */
function stripCanvas(bmp: ImageBitmap, band: Band, mode: 'bar' | 'overlay'): HTMLCanvasElement {
  const bandH = Math.max(12, Math.round(bmp.height * band.frac));
  const scale = Math.min(3, Math.max(1, 1800 / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bandH * scale);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, band.top ? 0 : bmp.height - bandH, bmp.width, bandH, 0, 0, c.width, c.height);
  const img = g.getImageData(0, 0, c.width, c.height);
  const px = img.data;
  if (mode === 'overlay') {
    for (let i = 0; i < px.length; i += 4) {
      const v = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const sat = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]);
      // Near-white, low-color pixels are the printed text.
      const ink = v > 205 && sat < 40 ? 0 : 255;
      px[i] = px[i + 1] = px[i + 2] = ink;
    }
  } else {
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const mean = sum / (px.length / 4);
    const invert = mean < 128; // light text on a dark bar → flip
    for (let i = 0; i < px.length; i += 4) {
      let v = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (invert) v = 255 - v;
      v = v > 150 ? 255 : v < 90 ? 0 : (v - 90) * (255 / 60);
      px[i] = px[i + 1] = px[i + 2] = v;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

const DEFAULT_PROFILE: StampProfile = {
  bands: [
    { top: false, frac: 0.07 },
    { top: false, frac: 0.12 },
    { top: true, frac: 0.08 },
  ],
  dateOrder: 'auto',
  overlay: false,
};

/**
 * Read the date/time stamp from a trail-cam photo. Looks where the camera's brand prints it
 * (bottom bar for most, top for some), and also tries white text printed straight on the photo.
 */
export async function readStamp(photo: Blob, now = Date.now(), profile: StampProfile = DEFAULT_PROFILE): Promise<StampReading | null> {
  const run = async () => {
    const bmp = await createImageBitmap(photo);
    try {
      const worker = await getWorker();
      const modes: ('bar' | 'overlay')[] = profile.overlay ? ['overlay', 'bar'] : ['bar'];
      const tries: [Band, 'bar' | 'overlay'][] = [];
      for (const band of profile.bands) for (const m of modes) tries.push([band, m]);
      // Last resort for bar cameras: the first band as plain white text.
      if (!profile.overlay) tries.push([profile.bands[0], 'overlay']);
      for (const [band, mode] of tries) {
        const { data } = await worker.recognize(stripCanvas(bmp, band, mode));
        const r = parseStamp(data.text, now, profile.dateOrder);
        if (r) return r;
      }
      return null;
    } finally {
      bmp.close();
    }
  };
  // One OCR at a time keeps phones responsive.
  const p = queue.then(run, run);
  queue = p.catch(() => null);
  return p;
}

/**
 * Capture time from a file name, when a camera or its app puts it there
 * (e.g. "IMG_20261124_065213.jpg", "2026-11-24 06-52-13.jpg"). Returns local "YYYY-MM-DDTHH:MM".
 */
export function parseFilenameTime(name: string, now = Date.now()): string | null {
  const m = /(?<!\d)(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[ _T-]+(\d{2})[-_.:h]?(\d{2})(?:[-_.:m]?(\d{2}))?(?!\d)/.exec(name);
  if (!m) return null;
  const [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || y < 2015) return null;
  if (Date.UTC(y, mo - 1, d, h, mi) > now + 2 * 86400000) return null;
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}`;
}
