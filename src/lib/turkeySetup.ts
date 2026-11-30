// Turkey setup for a morning (or any time): where the roost is from you, when birds fly down,
// where the sun is (sit with it behind you), and what the wind does to gobbles and calling.
import * as SunCalc from 'suncalc';
import { compass } from './weather';

export interface TurkeySetupInput {
  t: number;
  lat: number;
  lon: number;
  sunrise: number;
  legalStart: number;
  roost: { dirDeg: number; yards: number; source: 'marked' | 'gobbles' } | null;
  windFromDeg: number | null;
  windMph: number | null;
  rainChance: number | null;
}

export interface TurkeySetupAdvice {
  lines: { icon: string; text: string }[];
  sunDeg: number | null;
}

const fmt = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function turkeySetup(o: TurkeySetupInput): TurkeySetupAdvice {
  const lines: { icon: string; text: string }[] = [];
  lines.push({ icon: '⏰', text: `Be set up by ${fmt(o.legalStart - 15 * 60e3)}. Birds usually fly down around sunrise (${fmt(o.sunrise)}); listen for tree yelps and the first gobbles before then.` });

  if (o.roost) {
    const away = compass((o.roost.dirDeg + 180) % 360);
    const dir = compass(o.roost.dirDeg);
    const close = o.roost.yards < 100;
    lines.push({
      icon: '🌲',
      text: `${o.roost.source === 'gobbles' ? 'Likely roost' : 'Roost'} about ${o.roost.yards} yards ${dir}. ${close ? 'That is close: slip in quietly with no light, or back off to 100–150 yards.' : 'Get within 100–150 yards on the side he will head after fly-down (toward open feeding or strut areas).'} Walk in from the ${away} and don't cross open fields he can see from the roost.`,
    });
  } else lines.push({ icon: '🌲', text: 'No roost marked yet. Roost a bird the evening before with an owl hoot at dusk, then mark where he gobbled on the map.' });

  // Sun: a hunter in shadow, with the bird looking into the sun, is much harder to spot.
  let sunDeg: number | null = null;
  const pos = SunCalc.getPosition(new Date(Math.max(o.t, o.sunrise + 30 * 60e3)), o.lat, o.lon);
  // suncalc 2.x reports degrees: azimuth clockwise from north, altitude above the horizon.
  if (pos.altitude > -5) {
    sunDeg = ((pos.azimuth % 360) + 360) % 360;
    lines.push({ icon: '☀️', text: `The sun will be in the ${compass(sunDeg)}. Set up with it behind you (face ${compass((sunDeg + 180) % 360)}) against a tree wider than your shoulders, so a gobbler looks into the light and you sit in shade.` });
  }

  if (o.windFromDeg != null && o.windMph != null) {
    if (o.windMph >= 12) lines.push({ icon: '💨', text: `Windy (${Math.round(o.windMph)} mph from the ${compass(o.windFromDeg)}): gobbles don't carry and birds hang in sheltered hollows and the downwind side of ridges. Use a loud box call and move more.` });
    else lines.push({ icon: '💨', text: `Light wind from the ${compass(o.windFromDeg)}. You'll hear gobbles best from birds to the ${compass(o.windFromDeg)} (upwind sound carries to you); your calls carry farthest ${compass((o.windFromDeg + 180) % 360)}. Turkeys can't smell you, so play the wind for sound, not scent.` });
  }
  if (o.rainChance != null && o.rainChance >= 50) lines.push({ icon: '🌧', text: 'Rain likely: birds gobble less and head to open fields and pastures, where they can see. Set up on field edges and be patient.' });
  return { lines, sunDeg };
}
