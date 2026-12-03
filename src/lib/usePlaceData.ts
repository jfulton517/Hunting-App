// The stands, trail cameras, photos and deer for the property you're hunting.
import { useMemo } from 'react';
import { useData } from './data/store';
import { camerasForPlace, deerForPlace, savedPlaceFor, standsForPlace } from './placeStands';

export function usePlaceData(place: { lat: number; lon: number } | null | undefined) {
  const { rows } = useData();
  return useMemo(() => {
    const saved = savedPlaceFor(rows.places, place);
    const stands = standsForPlace(rows.stands, saved, place);
    const cameras = camerasForPlace(rows.cameras, saved, place);
    const camIds = new Set(cameras.map((c) => c.id));
    const sightings = rows.sightings.filter((s) => !s.camera_id || camIds.has(s.camera_id));
    const deer = deerForPlace(rows.deer, rows.sightings, camIds);
    return { saved, stands, cameras, camIds, sightings, deer };
  }, [rows.places, rows.stands, rows.cameras, rows.sightings, rows.deer, place?.lat, place?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
}
