// Stands and blinds belong to a hunting property: hunting Brady's shows Brady's blinds, hunting
// Percy Priest shows Percy Priest's. Older stands saved without a property count for the property
// they sit on (within 3 km), and get filed there automatically.
import type { SavedPlace, Stand } from './data/types';
import { distanceM } from './geo';
import { placeKey } from './placeWeather';

const NEAR_M = 3000;

/** The saved property for a spot (same place to ~1 km). */
export const savedPlaceFor = (places: SavedPlace[], p: { lat: number; lon: number } | null | undefined) =>
  p ? places.find((x) => placeKey(x) === placeKey(p)) : undefined;

/** Stands and blinds at the property you're hunting. */
export function standsForPlace<T extends Pick<Stand, 'place_id' | 'lat' | 'lon'>>(stands: T[], saved: SavedPlace | undefined, place: { lat: number; lon: number } | null | undefined): T[] {
  const near = (s: T) => !!place && s.lat != null && s.lon != null && distanceM(s.lat, s.lon, place.lat, place.lon) < NEAR_M;
  if (saved) return stands.filter((s) => s.place_id === saved.id || (!s.place_id && near(s)));
  // A spot that isn't a saved property: only unfiled stands on it (or with no location yet).
  return stands.filter((s) => !s.place_id && (s.lat == null || near(s)));
}

/**
 * Which property an unfiled stand belongs to: the closest saved property within 3 km, or the only
 * property you have when the stand has no location. Null when it can't tell.
 */
export function homeFor(stand: Pick<Stand, 'place_id' | 'lat' | 'lon'>, places: SavedPlace[]): string | null {
  if (stand.place_id) return null;
  if (stand.lat == null || stand.lon == null) return places.length === 1 ? places[0].id : null;
  let best: { id: string; d: number } | null = null;
  for (const p of places) {
    const d = distanceM(stand.lat, stand.lon, p.lat, p.lon);
    if (d < NEAR_M && (!best || d < best.d)) best = { id: p.id, d };
  }
  return best?.id ?? null;
}

// ---------------------------------------------------------------- cameras and deer

/** Trail cameras at the property you're hunting (same rule as stands). */
export const camerasForPlace = standsForPlace;

/**
 * Deer at the property: ones photographed by its trail cameras. A deer with no photos from any
 * camera yet (added by hand) can't be placed, so it shows everywhere.
 */
export function deerForPlace<D extends { id: string }>(
  deer: D[],
  sightings: { deer_id: string | null; camera_id: string | null }[],
  placeCameraIds: Set<string>,
): D[] {
  const where = new Map<string, Set<string>>();
  for (const s of sightings) {
    if (!s.deer_id || !s.camera_id) continue;
    if (!where.has(s.deer_id)) where.set(s.deer_id, new Set());
    where.get(s.deer_id)!.add(s.camera_id);
  }
  return deer.filter((d) => {
    const cams = where.get(d.id);
    return !cams || [...cams].some((c) => placeCameraIds.has(c));
  });
}
