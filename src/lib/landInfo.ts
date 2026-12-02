// One description of a piece of public hunting land, whether it came from TWRA (Tennessee) or
// PAD-US (everywhere else): what it is, whether it's a WMA, who manages it, and where the rules are.
import { regLinks, type RegLink } from './huntRegs';
import { classify, HUNT_CLASS, type HuntClass, type PadAttrs } from './publicLand';
import { areaLink, TWRA_LAYERS, type TwraUnit } from './twraLands';

export interface LandInfo {
  name: string;
  /** e.g. "Wildlife Management Area", "National Forest" */
  type: string;
  isWma: boolean;
  /** Short status, e.g. "Open to hunting", "Safety zone: no hunting" */
  status: string;
  color: string;
  manager: string;
  acres: number | null;
  advice: string;
  links: RegLink[];
  source: 'TWRA' | 'PAD-US';
  /** Hunting allowed here at all (false for safety zones, private land, parks) */
  huntable: boolean;
}

const DES_LABEL: Record<string, string> = {
  NF: 'National Forest',
  NG: 'National Grassland',
  NWR: 'National Wildlife Refuge',
  PUB: 'BLM public land',
  NRA: 'National Recreation Area',
  WA: 'Wilderness Area',
  WSA: 'Wilderness Study Area',
  MIL: 'Military land',
  REC: 'Recreation area',
  ACC: 'Access area',
  SCA: 'State conservation area',
  SREC: 'State recreation area',
  SRMA: 'State resource management area',
  SOTH: 'State land',
  FOTH: 'Federal land',
  RMA: 'Resource management area',
};
const MANAGER_LABEL: Record<string, string> = {
  USFS: 'U.S. Forest Service',
  BLM: 'Bureau of Land Management',
  FWS: 'U.S. Fish & Wildlife Service',
  USACE: 'U.S. Army Corps of Engineers',
  TVA: 'Tennessee Valley Authority',
  DOD: 'Department of Defense',
  USBR: 'Bureau of Reclamation',
  SFW: 'State fish & wildlife agency',
  SDNR: 'State natural resources dept.',
  SDC: 'State conservation dept.',
  SLB: 'State land board',
  OTHS: 'State agency',
};
const WMA_RX = /wildlife management|\bWMA\b|game land|game area|wildlife area|public hunting|hunting area|game management/i;

const rgb = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** PAD-US record → LandInfo (outside Tennessee). */
export function fromPadus(a: PadAttrs & { Unit_Nm?: string | null; Loc_Nm?: string | null; Loc_Mang?: string | null; GIS_Acres?: number | null; State_Nm?: string | null }): LandInfo {
  const hunt: HuntClass = classify(a);
  const name = s(a.Loc_Nm) || s(a.Unit_Nm) || 'Public land';
  const ds = s(a.Loc_Ds);
  const type = ds && !/^\d+$/.test(ds) && ds.length > 3 ? ds : DES_LABEL[s(a.Des_Tp)] ?? 'Public land';
  const isWma = hunt === 'wma' || WMA_RX.test(`${name} ${type}`);
  return {
    name,
    type: isWma && !WMA_RX.test(type) ? `${type} (WMA)` : type,
    isWma,
    status: HUNT_CLASS[hunt].label,
    color: rgb(HUNT_CLASS[hunt].color),
    manager: s(a.Loc_Mang) || MANAGER_LABEL[s(a.Mang_Name)] || s(a.Mang_Name),
    acres: typeof a.GIS_Acres === 'number' ? Math.round(a.GIS_Acres) : null,
    advice: HUNT_CLASS[hunt].note,
    links: hunt === 'private' || hunt === 'nohunt' ? [] : regLinks({ name, state: s(a.State_Nm) || null, manager: s(a.Mang_Name) }),
    source: 'PAD-US',
    huntable: hunt === 'wma' || hunt === 'open' || hunt === 'check',
  };
}

const TWRA_TYPE: Record<string, string> = {
  WMA: 'Wildlife Management Area',
  PHA: 'Public Hunting Area',
  REFUGE: 'Wildlife refuge',
};

/** TWRA record → LandInfo (Tennessee). */
export function fromTwra(u: TwraUnit, props?: Record<string, unknown>): LandInfo {
  const t = u.type.toUpperCase();
  const type = TWRA_TYPE[t] ?? (t.includes('WMA') ? 'Wildlife Management Area' : u.type || (u.kind === 'safety' ? 'Safety zone' : u.kind === 'private' ? 'Private property' : u.kind === 'bear' ? 'Bear reserve' : 'TWRA hunting land'));
  const huntable = u.kind === 'hunt' || u.kind === 'quota';
  return {
    name: u.name,
    type,
    isWma: /WMA|wildlife management/i.test(`${u.type} ${u.name}`),
    status: TWRA_LAYERS[u.kind].label,
    color: TWRA_LAYERS[u.kind].color,
    manager: u.manager,
    acres: u.acres,
    advice: u.advice,
    links: huntable ? regLinks({ name: u.name, state: 'TN', specific: u.link ?? (props ? areaLink(props) : null) }) : [],
    source: 'TWRA',
    huntable,
  };
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Popup shown on the map where you tap. */
export function landPopupHtml(items: LandInfo[]): string {
  if (!items.length) return '<div class="land-pop"><strong>Not mapped public hunting land</strong><p>Treat it as private: hunt only with the landowner’s permission.</p></div>';
  return items
    .slice(0, 3)
    .map(
      (i) => `<div class="land-pop">
  <div class="land-pop-head"><i style="background:${esc(i.color)}"></i><strong>${esc(i.name)}</strong></div>
  <div class="land-pop-type">${i.isWma ? '<span class="wma-badge">WMA</span> ' : ''}${esc(i.type)}</div>
  <div class="land-pop-meta">${esc([i.manager, i.acres ? `${i.acres.toLocaleString()} acres` : ''].filter(Boolean).join(' · '))}</div>
  <div class="land-pop-status${i.huntable ? '' : ' no'}">${esc(i.status)}</div>
  <p>${esc(i.advice)}</p>
  ${i.links.length ? `<div class="land-pop-links">${i.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noreferrer">${esc(l.label)}</a>`).join('')}</div>` : ''}
  <div class="land-pop-src">Source: ${i.source === 'TWRA' ? 'TWRA' : 'USGS PAD-US'}</div>
</div>`,
    )
    .join('');
}
