import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { getDevicePosition } from '../lib/location';

const SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

/** Small satellite map for dropping or dragging a pin to set a property's spot. */
export default function MapPicker({ lat, lon, onChange }: { lat: number | null; lon: number | null; onChange: (lat: number, lon: number) => void }) {
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Drop or move the pin and report its spot.
  const place = (la: number, lo: number) => {
    const m = map.current;
    if (!m) return;
    if (!marker.current) {
      marker.current = L.marker([la, lo], { draggable: true }).addTo(m);
      marker.current.on('dragend', () => {
        const p = marker.current!.getLatLng();
        cb.current(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
      });
    } else {
      marker.current.setLatLng([la, lo]);
    }
    cb.current(Number(la.toFixed(6)), Number(lo.toFixed(6)));
  };

  useEffect(() => {
    if (!el.current || map.current) return;
    const start: [number, number] = lat != null && lon != null ? [lat, lon] : [39.5, -86.5];
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(start, lat != null ? 16 : 5);
    map.current = m;
    L.tileLayer(SAT, { attribution: 'Imagery © Esri', maxNativeZoom: 19, maxZoom: 20 }).addTo(m);
    if (lat != null && lon != null) place(lat, lon);
    m.on('click', (e: L.LeafletMouseEvent) => place(e.latlng.lat, e.latlng.lng));
    setTimeout(() => m.invalidateSize(), 60);
    // If we have no pin yet, try to center on the hunter's location.
    if (lat == null || lon == null) {
      getDevicePosition()
        .then((p) => map.current?.setView([p.lat, p.lon], 15))
        .catch(() => {});
    }
    return () => {
      m.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="map-picker">
      <div ref={el} className="map-picker-canvas" />
      <div className="row">
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              const p = await getDevicePosition();
              map.current?.setView([p.lat, p.lon], 16);
              place(p.lat, p.lon);
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Locating…' : '📍 Jump to my location'}
        </button>
        <span className="small muted">Tap the map to drop a pin, or drag it.</span>
      </div>
      {err && <p className="error small">{err}</p>}
    </div>
  );
}
