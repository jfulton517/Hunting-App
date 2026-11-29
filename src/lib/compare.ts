// Compare the forecast across hunting places, day by day.
import { withArea } from './area';
import type { DayForecast, ScoreWindow } from './forecast';

export interface PlaceForecast {
  id: string;
  name: string;
  days: DayForecast[];
  /** Area rating multiplier from public harvest data (1 = none/typical) */
  areaFactor?: number | null;
}

export interface CompareCell {
  placeId: string;
  /** Day score with the area rating applied (used to rank places) */
  score: number;
  /** The day's weather/conditions score alone */
  dayScore: number;
  best: ScoreWindow | null;
  estimated: boolean;
}

export interface CompareDay {
  key: string;
  midnight: number;
  cells: CompareCell[];
  bestPlaceId: string | null;
  /** Points between the best and second-best place (0–100 scale) */
  margin: number;
}

export interface PlaceSummary {
  id: string;
  name: string;
  /** Average of the place's 3 best days in the range */
  topDays: number;
  /** Days where this place is the best choice */
  wins: number;
}

/** Line up each place's days by date and pick the best place for each day. */
export function compareDays(places: PlaceForecast[], nDays: number): CompareDay[] {
  const keys = new Map<string, number>();
  for (const p of places) for (const d of p.days.slice(0, nDays)) if (!keys.has(d.key)) keys.set(d.key, d.midnight);
  return [...keys.entries()]
    .sort((a, b) => a[1] - b[1])
    .slice(0, nDays)
    .map(([key, midnight]) => {
      const cells: CompareCell[] = places.flatMap((p) => {
        const d = p.days.find((x) => x.key === key);
        return d ? [{ placeId: p.id, score: withArea(d.score, p.areaFactor), dayScore: d.score, best: d.best, estimated: d.estimated }] : [];
      });
      const ranked = [...cells].sort((a, b) => b.score - a.score);
      const margin = ranked.length > 1 ? ranked[0].score - ranked[1].score : 0;
      // A tie (or near tie) isn't a real difference.
      return { key, midnight, cells, bestPlaceId: ranked.length > 1 && margin >= 2 ? ranked[0].placeId : null, margin };
    });
}

export function summarizePlaces(places: PlaceForecast[], days: CompareDay[]): PlaceSummary[] {
  return places
    .map((p) => {
      const scores = days.map((d) => d.cells.find((c) => c.placeId === p.id)?.score ?? 0).sort((a, b) => b - a);
      const top = scores.slice(0, 3);
      return {
        id: p.id,
        name: p.name,
        topDays: top.length ? top.reduce((a, b) => a + b, 0) / top.length : 0,
        wins: days.filter((d) => d.bestPlaceId === p.id).length,
      };
    })
    .sort((a, b) => b.wins - a.wins || b.topDays - a.topDays);
}
