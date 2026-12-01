// Trail camera brands: where each prints its info strip (date, time, temperature), how it
// usually writes the date, and how to get full-size photos out of its app. The stamp reader and
// the AI use this to read photos correctly; a camera's own date-format setting overrides it.

export type DateOrder = 'auto' | 'MDY' | 'DMY' | 'YMD';
export type ClockFormat = 'auto' | '12' | '24';

/** Where to look for the stamp, in order. `frac` is the band height as a share of the photo. */
export interface Band {
  top: boolean;
  frac: number;
}

export interface CameraBrand {
  id: string;
  name: string;
  /** Popular models, to help people find theirs */
  models: string;
  bands: Band[];
  dateOrder: DateOrder;
  /** Prints white text straight on the picture (no solid bar) */
  overlay?: boolean;
  /** How the strip usually looks, for the AI */
  stampHint: string;
  /** How to get original photos out (keeps the date in the file when possible) */
  exportTip: string;
}

const BOTTOM: Band[] = [
  { top: false, frac: 0.07 },
  { top: false, frac: 0.12 },
  { top: true, frac: 0.08 },
];
const BOTTOM_THIN: Band[] = [
  { top: false, frac: 0.05 },
  { top: false, frac: 0.08 },
  { top: false, frac: 0.13 },
  { top: true, frac: 0.08 },
];
const BOTH: Band[] = [
  { top: false, frac: 0.07 },
  { top: true, frac: 0.07 },
  { top: false, frac: 0.12 },
  { top: true, frac: 0.12 },
];

export const CAMERA_BRANDS: CameraBrand[] = [
  {
    id: 'browning',
    name: 'Browning',
    models: 'Strike Force, Dark Ops, Recon Force, Spec Ops, Defender & Cellular',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'black bar along the bottom with the Browning logo, temperature (°F and °C), moon phase, date (MM/DD/YYYY) and time (12-hour with AM/PM)',
    exportTip: 'From the camera’s SD card, copy the files straight to your phone or computer. In the Browning Trail Cameras app, open a photo and use Save or Download (HD where offered).',
  },
  {
    id: 'bushnell',
    name: 'Bushnell',
    models: 'Core, Core DS, Trophy Cam, CelluCORE, Impulse',
    bands: BOTTOM,
    dateOrder: 'auto',
    stampHint: 'black bar along the bottom with temperature, moon phase, date and time; the date can be MM-DD-YYYY or MM/DD/YYYY and the time may be 24-hour',
    exportTip: 'Copy from the SD card, or in the Bushnell app open each photo and save it (request HD when available).',
  },
  {
    id: 'moultrie',
    name: 'Moultrie',
    models: 'Edge, Delta, Micro, Moultrie Mobile cellular',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom with the Moultrie logo, temperature, moon phase, camera name, date (MM/DD/YYYY) and 12-hour time',
    exportTip: 'Copy from the SD card, or in the Moultrie Mobile app select photos and Download/Save to your phone.',
  },
  {
    id: 'spypoint',
    name: 'SPYPOINT',
    models: 'Flex, Link-Micro, Force, Link-S',
    bands: BOTTOM_THIN,
    dateOrder: 'auto',
    stampHint: 'thin bar along the bottom with temperature, moon phase, date and time; the date format follows the camera settings',
    exportTip: 'In the SPYPOINT app, open a photo and tap Download (request HD for the full photo). Downloads from the app often lose the date inside the file, so the app reads the printed strip.',
  },
  {
    id: 'tactacam',
    name: 'Tactacam Reveal',
    models: 'Reveal X, X-Pro, SK, Ultra',
    bands: BOTTOM_THIN,
    dateOrder: 'MDY',
    stampHint: 'thin bar along the bottom with the REVEAL logo, temperature, moon phase, date (MM/DD/YYYY) and 12-hour time',
    exportTip: 'In the Reveal app, open a photo and Save to Phone (request HD where offered).',
  },
  {
    id: 'stealthcam',
    name: 'Stealth Cam',
    models: 'Fusion, Deceptor, DS4K, Browtine, Revolver',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom with the Stealth Cam logo, temperature, moon phase, date (MM/DD/YYYY) and time',
    exportTip: 'Copy from the SD card, or in the Command Pro app open each photo and download it.',
  },
  {
    id: 'wildgame',
    name: 'Wildgame Innovations',
    models: 'Terra, Mirage, Insite Cell, Mini Cam',
    bands: BOTH,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom (some models at the top) with temperature, moon phase, date (MM/DD/YYYY) and time',
    exportTip: 'Copy from the SD card, or save photos from the Wildgame app.',
  },
  {
    id: 'cuddeback',
    name: 'Cuddeback',
    models: 'CuddeLink, Hawk, Tough, Dual Flash',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom with the Cuddeback name, temperature, moon phase, date and time',
    exportTip: 'Copy from the SD card or CuddeLink home camera, or save from the CuddeLink portal.',
  },
  {
    id: 'muddy',
    name: 'Muddy',
    models: 'Manifest, Pro Cam, Mud',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom with temperature, moon phase, date (MM/DD/YYYY) and time',
    exportTip: 'Copy from the SD card, or save photos from the Muddy app.',
  },
  {
    id: 'covert',
    name: 'Covert',
    models: 'WC30, Code Black, AW1, MP-series',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom with the Covert logo, temperature, moon phase, date and time',
    exportTip: 'Copy from the SD card, or save photos from the Covert Wireless app.',
  },
  {
    id: 'primos',
    name: 'Primos',
    models: 'Autopilot, Proof Cam',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom with temperature, moon phase, date and time',
    exportTip: 'Copy from the SD card.',
  },
  {
    id: 'reconyx',
    name: 'Reconyx',
    models: 'HyperFire 2, MicroFire, HyperFire 4K',
    bands: BOTH,
    dateOrder: 'auto',
    stampHint: 'info bars at the bottom (and some models the top) with RECONYX, event number, moon phase, temperature, date and time; the time is often 24-hour',
    exportTip: 'Copy from the SD card (keeps full date and time in the file).',
  },
  {
    id: 'exodus',
    name: 'Exodus',
    models: 'Render, Lift, Rival',
    bands: BOTTOM,
    dateOrder: 'MDY',
    stampHint: 'bar along the bottom with temperature, moon phase, date and time',
    exportTip: 'Copy from the SD card.',
  },
  {
    id: 'budget',
    name: 'GardePro, Campark & other budget cams',
    models: 'GardePro, Campark, Victure, WOSPORTS, Apeman, Usogood',
    bands: BOTH,
    dateOrder: 'auto',
    overlay: true,
    stampHint: 'bar or plain text along the bottom (sometimes the top) with temperature, date and time; dates are often YYYY/MM/DD or DD/MM/YYYY with a 24-hour clock',
    exportTip: 'Copy from the SD card.',
  },
  {
    id: 'other',
    name: 'Other / not sure',
    models: 'Any camera',
    bands: [...BOTH, { top: false, frac: 0.05 }],
    dateOrder: 'auto',
    overlay: true,
    stampHint: 'a date and time printed somewhere along the bottom or top edge',
    exportTip: 'Copy original files from the SD card when you can: they carry the date and time inside the file.',
  },
];

export const brandById = (id: string | null | undefined): CameraBrand => CAMERA_BRANDS.find((b) => b.id === id) ?? CAMERA_BRANDS[CAMERA_BRANDS.length - 1];

export const DATE_ORDER_LABEL: Record<DateOrder, string> = {
  auto: 'Automatic',
  MDY: 'Month/Day/Year (11/24/2026)',
  DMY: 'Day/Month/Year (24/11/2026)',
  YMD: 'Year-Month-Day (2026-11-24)',
};

/** The settings the stamp reader needs for one camera. */
export interface StampProfile {
  bands: Band[];
  dateOrder: DateOrder;
  overlay: boolean;
}

export function stampProfile(cam: { brand?: string | null; date_order?: DateOrder | null } | null | undefined): StampProfile {
  const b = brandById(cam?.brand);
  const order = cam?.date_order && cam.date_order !== 'auto' ? cam.date_order : b.dateOrder;
  return { bands: b.bands, dateOrder: order, overlay: !!b.overlay };
}
