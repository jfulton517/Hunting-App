// Where to find the rules for a piece of public hunting land: the state wildlife agency's site,
// federal rules for refuges, and a search for that specific area's regulations.
import { ALL_STATES } from './regs';

/** Each state wildlife agency's website (seasons, licenses, WMA and public land regulations). */
export const AGENCY_SITE: Record<string, string> = {
  AL: 'https://www.outdooralabama.com/',
  AK: 'https://www.adfg.alaska.gov/',
  AZ: 'https://www.azgfd.com/',
  AR: 'https://www.agfc.com/',
  CA: 'https://wildlife.ca.gov/',
  CO: 'https://cpw.state.co.us/',
  CT: 'https://portal.ct.gov/deep',
  DE: 'https://dnrec.delaware.gov/fish-wildlife/',
  FL: 'https://myfwc.com/',
  GA: 'https://georgiawildlife.com/',
  HI: 'https://dlnr.hawaii.gov/dofaw/',
  ID: 'https://idfg.idaho.gov/',
  IL: 'https://dnr.illinois.gov/',
  IN: 'https://www.in.gov/dnr/',
  IA: 'https://www.iowadnr.gov/',
  KS: 'https://ksoutdoors.com/',
  KY: 'https://fw.ky.gov/',
  LA: 'https://www.wlf.louisiana.gov/',
  ME: 'https://www.maine.gov/ifw/',
  MD: 'https://dnr.maryland.gov/',
  MA: 'https://www.mass.gov/orgs/division-of-fisheries-and-wildlife',
  MI: 'https://www.michigan.gov/dnr',
  MN: 'https://www.dnr.state.mn.us/',
  MS: 'https://www.mdwfp.com/',
  MO: 'https://mdc.mo.gov/',
  MT: 'https://fwp.mt.gov/',
  NE: 'https://outdoornebraska.gov/',
  NV: 'https://www.ndow.org/',
  NH: 'https://www.wildlife.nh.gov/',
  NJ: 'https://dep.nj.gov/njfw/',
  NM: 'https://www.wildlife.state.nm.us/',
  NY: 'https://dec.ny.gov/',
  NC: 'https://www.ncwildlife.org/',
  ND: 'https://gf.nd.gov/',
  OH: 'https://ohiodnr.gov/',
  OK: 'https://www.wildlifedepartment.com/',
  OR: 'https://myodfw.com/',
  PA: 'https://www.pgc.pa.gov/',
  RI: 'https://dem.ri.gov/',
  SC: 'https://www.dnr.sc.gov/',
  SD: 'https://gfp.sd.gov/',
  TN: 'https://www.tn.gov/twra.html',
  TX: 'https://tpwd.texas.gov/',
  UT: 'https://wildlife.utah.gov/',
  VT: 'https://vtfishandwildlife.com/',
  VA: 'https://dwr.virginia.gov/',
  WA: 'https://wdfw.wa.gov/',
  WV: 'https://wvdnr.gov/',
  WI: 'https://dnr.wisconsin.gov/',
  WY: 'https://wgfd.wyo.gov/',
};

/** Hunting rules for every national wildlife refuge open to hunting (50 CFR Part 32). */
export const REFUGE_RULES_URL = 'https://www.ecfr.gov/current/title-50/chapter-I/subchapter-C/part-32';

export interface RegLink {
  label: string;
  url: string;
}

const search = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

/** Links to the rules for one area, most specific first. */
export function regLinks(o: { name: string; state: string | null; manager?: string | null; specific?: string | null }): RegLink[] {
  const out: RegLink[] = [];
  const st = o.state ? o.state.toUpperCase() : null;
  const agency = st ? ALL_STATES[st]?.agency : undefined;
  const stateName = st ? ALL_STATES[st]?.name : undefined;
  if (o.specific) out.push({ label: `${agency ?? 'Agency'} page for this area`, url: o.specific });
  if (o.manager === 'FWS') out.push({ label: 'Refuge hunting rules (federal)', url: REFUGE_RULES_URL });
  if (st && AGENCY_SITE[st]) out.push({ label: `${agency ?? stateName ?? st} seasons & regulations`, url: AGENCY_SITE[st] });
  out.push({ label: 'Search this area’s hunting rules', url: search(`${o.name}${stateName ? ` ${stateName}` : ''} hunting regulations`) });
  return out;
}
