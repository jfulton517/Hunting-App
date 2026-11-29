// Public harvest data for the area around a hunting spot (county or management unit):
// how many deer and turkeys hunters took there last season, the buck/doe split, the trend,
// size reports, and disease news. Turned into an "area rating" that nudges which spot
// looks best. The data lags a season and comes from state wildlife agencies and news, so
// it only shifts a spot's score by up to ±15%. The day's weather still matters most.
import type { Species } from './scoring';

export interface AreaSource {
  title: string;
  url: string;
}

export type Trophy = 'low' | 'average' | 'high';
export type Disease = 'none' | 'cwd' | 'ehd';

export interface AreaStats {
  /** County, parish, or management unit the numbers are for */
  county?: string | null;
  state?: string | null;
  /** Season the numbers are from, e.g. "2025-26" */
  season?: string | null;
  /** Total deer harvested in the area that season */
  harvest?: number | null;
  /** Bucks (antlered) and does/button bucks (antlerless) */
  antlered?: number | null;
  antlerless?: number | null;
  /** Land area of the county/unit, square miles */
  areaSqMi?: number | null;
  /** Change in deer harvest vs. the previous season or 5-year average, % */
  trendPct?: number | null;
  /** Size reputation: record-book entries, big-buck news, average antler size */
  trophy?: Trophy | null;
  /** Recent disease: chronic wasting disease zone or a hemorrhagic disease (EHD) die-off */
  disease?: Disease | null;
  /** Spring turkey harvest and its trend */
  turkeyHarvest?: number | null;
  turkeyTrendPct?: number | null;
  notes?: string | null;
  sources?: AreaSource[];
  /** ISO date the data was added */
  updatedAt?: string | null;
  by?: 'manual' | 'ai' | null;
}

export interface AreaRating {
  /** Multiplier applied to the spot's daily scores, 0.85–1.15 */
  factor: number;
  /** 1–10 rating of the area itself (5.5 = typical) */
  rating: number;
  reasons: string[];
  /** Deer (or turkeys) taken per square mile */
  perSqMi: number | null;
  /** Share of the deer harvest that was bucks, 0–1 */
  buckShare: number | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** True when there's at least one number or note that can change the rating. */
export function hasAreaData(a: AreaStats | null | undefined): a is AreaStats {
  if (!a) return false;
  return [a.harvest, a.antlered, a.antlerless, a.trendPct, a.turkeyHarvest, a.turkeyTrendPct].some((v) => num(v) != null) || !!a.trophy || (!!a.disease && a.disease !== 'none');
}

/**
 * Rate an area from its public harvest data. Typical values are neutral: about 3 deer
 * harvested per square mile (≈1.3 bucks), or 0.6 spring gobblers per square mile.
 * Each signal adds or subtracts; a missing signal counts as typical.
 */
export function rateArea(a: AreaStats | null | undefined, species: Species): AreaRating | null {
  if (!hasAreaData(a)) return null;
  const reasons: string[] = [];
  let z = 0;
  const sqmi = num(a.areaSqMi);
  const antlered = num(a.antlered);
  const antlerless = num(a.antlerless);
  const harvest = num(a.harvest) ?? (antlered != null && antlerless != null ? antlered + antlerless : null);
  const buckShare = antlered != null && harvest ? clamp(antlered / harvest, 0, 1) : null;
  let perSqMi: number | null = null;

  if (species === 'deer') {
    if (harvest != null && sqmi && sqmi > 0) {
      perSqMi = harvest / sqmi;
      // Doubling the harvest density over typical is worth +0.5.
      const s = clamp(Math.log2(perSqMi / 3) * 0.5, -0.8, 0.8);
      z += s;
      reasons.push(`${perSqMi.toFixed(1)} deer taken per sq mi (${s >= 0.1 ? 'above' : s <= -0.1 ? 'below' : 'about'} typical)`);
      if (antlered != null) {
        const b = antlered / sqmi;
        const sb = clamp(Math.log2(b / 1.3) * 0.25, -0.4, 0.4);
        z += sb;
        reasons.push(`${b.toFixed(1)} bucks per sq mi`);
      }
    } else if (harvest != null) {
      reasons.push(`${harvest.toLocaleString()} deer taken (add the county's square miles to compare density)`);
    }
    if (buckShare != null) reasons.push(`${Math.round(buckShare * 100)}% of the harvest was bucks`);
    const trend = num(a.trendPct);
    if (trend != null) {
      z += clamp(trend / 20, -1, 1) * 0.4;
      reasons.push(`Harvest ${trend >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(trend))}% from before`);
    }
    if (a.trophy === 'high') {
      z += 0.5;
      reasons.push('Known for big bucks (record-book entries or big-buck reports)');
    } else if (a.trophy === 'low') {
      z -= 0.3;
      reasons.push('Few big bucks reported');
    }
    if (a.disease === 'ehd') {
      z -= 0.5;
      reasons.push('Recent EHD die-off: fewer deer than the harvest suggests');
    } else if (a.disease === 'cwd') {
      z -= 0.2;
      reasons.push('CWD zone: check carcass-transport and testing rules');
    }
  } else {
    const t = num(a.turkeyHarvest);
    if (t != null && sqmi && sqmi > 0) {
      perSqMi = t / sqmi;
      const s = clamp(Math.log2(perSqMi / 0.6) * 0.5, -0.8, 0.8);
      z += s;
      reasons.push(`${perSqMi.toFixed(2)} gobblers taken per sq mi (${s >= 0.1 ? 'above' : s <= -0.1 ? 'below' : 'about'} typical)`);
    } else if (t != null) {
      reasons.push(`${t.toLocaleString()} turkeys taken (add the county's square miles to compare density)`);
    }
    const trend = num(a.turkeyTrendPct);
    if (trend != null) {
      z += clamp(trend / 20, -1, 1) * 0.4;
      reasons.push(`Turkey harvest ${trend >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(trend))}%`);
    }
    if (!reasons.length) return null;
  }

  // Soft cap so several strong signals approach, but rarely hit, the ±15% limit.
  z = Math.tanh(z);
  return {
    factor: Math.round((1 + 0.15 * z) * 1000) / 1000,
    rating: Math.round((5.5 + 4.5 * z) * 10) / 10,
    reasons,
    perSqMi,
    buckShare,
  };
}

/** Apply an area factor to a 0–100 daily score. */
export function withArea(score: number, factor: number | null | undefined): number {
  return factor ? Math.round(clamp(score * factor, 0, 100)) : score;
}

/** How old the data is, in seasons, to warn when it's stale. */
export function areaAgeDays(a: AreaStats, now = Date.now()): number | null {
  if (!a.updatedAt) return null;
  const t = Date.parse(a.updatedAt);
  return Number.isFinite(t) ? Math.floor((now - t) / 86400e3) : null;
}

/** Clean up data from the AI or a form so only valid fields are stored. */
export function sanitizeArea(raw: unknown): AreaStats {
  const r = (raw ?? {}) as Record<string, unknown>;
  const n = (k: string) => {
    const v = typeof r[k] === 'string' ? Number(String(r[k]).replace(/[,%\s]/g, '')) : r[k];
    return num(v);
  };
  const s = (k: string, max = 120) => (typeof r[k] === 'string' && r[k] ? String(r[k]).slice(0, max) : null);
  const trophy = (['low', 'average', 'high'] as const).find((t) => t === r.trophy) ?? null;
  const disease = (['none', 'cwd', 'ehd'] as const).find((t) => t === r.disease) ?? null;
  const sources = Array.isArray(r.sources)
    ? (r.sources as unknown[])
        .map((x) => x as Record<string, unknown>)
        .filter((x) => typeof x?.url === 'string' && /^https?:\/\//.test(x.url as string))
        .slice(0, 8)
        .map((x) => ({ title: String(x.title ?? x.url).slice(0, 160), url: String(x.url).slice(0, 500) }))
    : [];
  return {
    county: s('county'),
    state: s('state', 40),
    season: s('season', 20),
    harvest: n('harvest'),
    antlered: n('antlered'),
    antlerless: n('antlerless'),
    areaSqMi: n('areaSqMi'),
    trendPct: n('trendPct'),
    trophy,
    disease,
    turkeyHarvest: n('turkeyHarvest'),
    turkeyTrendPct: n('turkeyTrendPct'),
    notes: s('notes', 1200),
    sources,
    updatedAt: s('updatedAt', 40),
    by: r.by === 'ai' ? 'ai' : r.by === 'manual' ? 'manual' : null,
  };
}
