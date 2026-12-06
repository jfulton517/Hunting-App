import L from 'leaflet';
import { PARCEL_MIN_ZOOM, PARCEL_TILES } from './parcels';

/** Parcel outlines as a transparent overlay (lines recolored in CSS so they show on satellite). */
export function parcelLayer(): L.TileLayer {
  return L.tileLayer(PARCEL_TILES, {
    minZoom: PARCEL_MIN_ZOOM,
    maxZoom: 20,
    maxNativeZoom: 19,
    className: 'parcel-tiles',
    attribution: 'Parcels © Regrid',
    zIndex: 5,
  });
}
