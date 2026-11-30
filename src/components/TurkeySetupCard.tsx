import { useData } from '../lib/data/store';
import type { DayForecast } from '../lib/forecast';
import type { Stand } from '../lib/data/types';
import { HOUR } from '../lib/time';
import { nearestRoost } from '../lib/turkeyScout';
import { turkeySetup } from '../lib/turkeySetup';
import type { HourWeather } from '../lib/weather';

/** Turkey mode's setup card: roost, fly-down time, sun at your back, wind for sound. */
export function TurkeySetupCard({ day, wx, place, stand }: { day: DayForecast; wx: Map<number, HourWeather>; place: { lat: number; lon: number }; stand: Stand | null }) {
  const { rows } = useData();
  const from = stand && stand.lat != null && stand.lon != null ? { lat: stand.lat, lon: stand.lon } : place;
  const now = Date.now();
  // Plan around fly-down before light and after dark (for tomorrow morning); otherwise right now.
  const t = now < day.sun.sunrise || now > day.sun.sunset ? day.sun.sunrise : now;
  const w = wx.get(Math.floor(t / HOUR) * HOUR);
  const a = turkeySetup({
    t,
    lat: from.lat,
    lon: from.lon,
    sunrise: day.sun.sunrise,
    legalStart: day.legal[0],
    roost: nearestRoost(rows.marks, from.lat, from.lon, now),
    windFromDeg: w && w.windMph >= 2 ? w.windDirDeg : null,
    windMph: w?.windMph ?? null,
    rainChance: w?.precipProb ?? null,
  });
  return (
    <section className="card turkey-setup">
      <h3>🦃 Setup{stand ? `: ${stand.name}` : ''}</h3>
      {a.lines.map((l) => (
        <p key={l.text} className="small setup-line">
          <span>{l.icon}</span> {l.text}
        </p>
      ))}
      <p className="small muted">Turkeys can't smell you but see the smallest movement. Full camo, face mask and gloves, and stay still.</p>
    </section>
  );
}
