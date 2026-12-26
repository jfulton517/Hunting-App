// Teaching layer: turns a day's score into plain-language coaching so hunters learn *why* some
// days beat others — the season phase, the weather trigger that helps, and what's holding a day
// back. Pure and Leaflet-free so it's testable and works offline. It reads the same factors the
// score is built from (src/lib/scoring.ts) rather than re-deriving anything.
import type { DayForecast } from './forecast';
import type { Factor, Species } from './scoring';
import { huntability, scoreLabel } from './scoring';

export interface Lesson {
  text: string;
  effect: 'good' | 'bad' | 'info';
}

export interface DayExplanation {
  verdict: string;
  lessons: Lesson[];
}

const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

/** One representative factor per key, averaged over the day's legal shooting hours. */
function dayFactors(day: DayForecast): Map<string, { score: number; detail: string; label: string }> {
  const legal = day.hours.filter((h) => h.legal);
  const hours = legal.length ? legal : day.hours;
  const byKey = new Map<string, Factor[]>();
  for (const h of hours) for (const fa of h.factors) {
    if (!byKey.has(fa.key)) byKey.set(fa.key, []);
    byKey.get(fa.key)!.push(fa);
  }
  const out = new Map<string, { score: number; detail: string; label: string }>();
  for (const [key, list] of byKey) {
    const mean = avg(list.map((x) => x.score));
    const rep = list.reduce((a, b) => (Math.abs(b.score - mean) < Math.abs(a.score - mean) ? b : a));
    out.set(key, { score: mean, detail: rep.detail, label: rep.label });
  }
  return out;
}

/** The teaching principle behind the current season phase. */
function phaseLesson(day: DayForecast, species: Species): Lesson {
  const good = day.phase.multiplier >= 1.05;
  const info: Lesson['effect'] = good ? 'good' : day.phase.multiplier < 0.9 ? 'bad' : 'info';
  const deer: Record<string, string> = {
    early: 'Early season runs on food and routine: deer follow a tight bed-to-food pattern, so evenings near a food source beat mornings.',
    lull: 'The "October lull": daylight movement dips as bucks shift range before the rut. A sharp cold front is your best trigger right now.',
    prerut: 'Pre-rut: bucks are working scrapes and rub lines and starting to cruise, so mornings and all-day sits near sign get better by the day.',
    seeking: "The rut's seeking phase is the best week of the year — bucks are on their feet all day looking for does, so being in the woods matters far more than the weather.",
    peak: 'Peak breeding: bucks lock down with does and movement turns erratic. Hunt doe bedding and funnels, and sit all day rather than chasing a perfect forecast.',
    postrut: 'Post-rut: worn-down bucks swing back to food to recover. Afternoons over the best feed are where they show back up.',
    secondrut: 'Second rut: a few unbred and yearling does cycle into estrus, sparking a short second wave of daytime chasing.',
    late: 'Late season is about food and cold: deer feed at night and bed early, so the payoff sit is a cold afternoon over high-energy food, not the morning.',
  };
  const turkey: Record<string, string> = {
    breakup: 'Early spring: toms are still henned up and gobbling is just building, so be patient — it gets better each morning.',
    peakgobble: 'Peak gobbling: hens are starting to lay and breeding is in full swing, which is when toms sound off most. Be set up before first light.',
    nesting: 'Late spring: hens slip off to nest mid-morning, leaving lonely gobblers that answer well from mid-morning into early afternoon.',
    fall: 'Fall turkeys run in flocks and key on food — scatter a flock and call it back, or pattern their feeding.',
    off: 'Off-season in most states: good time to scout and roost birds for next spring.',
  };
  const text = (species === 'deer' ? deer[day.phase.key] : turkey[day.phase.key]) ?? `${day.phase.name}: ${day.phase.note}`;
  return { text, effect: info };
}

/** A weather trigger that's helping today, stated as a principle the hunter can reuse. */
function positiveWeatherLesson(day: DayForecast, species: Species, fac: Map<string, { score: number }>): Lesson | null {
  const coldFront = day.hours.some((h) => h.notes.some((n) => /cold front just passed/i.test(n)));
  if (species === 'deer' && coldFront)
    return { text: 'A cold front just passed — that drop in temperature is the single most reliable weather trigger for daylight deer movement. Get out.', effect: 'good' };
  if (species === 'deer' && day.tempAnomaly != null && day.tempAnomaly <= -6)
    return { text: `It's about ${Math.round(-day.tempAnomaly)}° colder than normal. Below-normal cold is the #1 weather trigger for daylight movement, so deer feed earlier and longer.`, effect: 'good' };
  const temp = fac.get('temp');
  if (species === 'deer' && temp && temp.score >= 0.9)
    return { text: 'Cool temperatures keep deer comfortable on their feet through legal light instead of bedding early.', effect: 'good' };
  if (species === 'turkey') {
    const sky = fac.get('sky');
    if (sky && sky.score >= 0.95) return { text: 'A clear, calm morning lets gobbles carry and birds hear your calls — classic good gobbling weather.', effect: 'good' };
  }
  const pressure = fac.get('pressure');
  if (pressure && pressure.score >= 0.95 && /rising/i.test((pressure as { detail?: string }).detail ?? ''))
    return { text: 'Rising pressure behind a front brings the settled, cooler air that gets animals moving.', effect: 'good' };
  return null;
}

/** The biggest thing holding the day back, stated as a lesson. */
function negativeWeatherLesson(day: DayForecast, species: Species, fac: Map<string, { score: number }>): Lesson | null {
  if (species === 'deer' && day.tempAnomaly != null && day.tempAnomaly >= 8)
    return { text: `It's about ${Math.round(day.tempAnomaly)}° warmer than normal. Warm spells keep deer bedded and feeding after dark, so daylight movement drops.`, effect: 'bad' };
  const entries = [...fac.entries()].filter(([k]) => ['temp', 'wind', 'precip', 'pressure', 'sky'].includes(k));
  const worst = entries.sort((a, b) => a[1].score - b[1].score)[0];
  if (!worst || worst[1].score > 0.5) return null;
  const [key] = worst;
  const deer: Record<string, string> = {
    wind: 'Strong wind is the drag today. Deer still move in a steady breeze, but once it turns strong and gusty they bed in sheltered, leeward cover and move less.',
    precip: 'Rain is the drag today. Deer bed down in steady rain — the best window is the hour right after it stops, when they get up to feed.',
    temp: 'Unseasonable warmth is the drag today. Deer shift feeding to after dark and bed longer, so daylight movement thins out.',
    pressure: 'A fast-falling barometer means a storm is moving in. Deer may feed hard just ahead of it, then shut down once it hits.',
  };
  const turkey: Record<string, string> = {
    wind: 'Wind is the drag today. Gobbling drops off once it tops about 6 mph and gobbles do not carry, so hunt sheltered hollows.',
    precip: 'Rain is the drag today. It roughly halves gobbling, so birds go quiet — hunt field edges where they move once it lets up.',
    temp: 'Temperature is working against gobbling today.',
    sky: 'Heavy overcast can push fly-down later and dampen gobbling.',
  };
  return { text: (species === 'deer' ? deer[key] : turkey[key]) ?? '', effect: 'bad' };
}

/**
 * Plain-language coaching for a day: a one-line verdict plus a few lessons that teach the hunter
 * *why* it rates the way it does (season phase, the weather trigger helping, and what's holding it
 * back). Returns at most three lessons so the card stays readable.
 */
export function explainDay(day: DayForecast, species: Species): DayExplanation {
  const label = scoreLabel(day.score).label;
  const fac = dayFactors(day);
  const lessons: Lesson[] = [phaseLesson(day, species)];
  const pos = positiveWeatherLesson(day, species, fac);
  const neg = negativeWeatherLesson(day, species, fac);
  if (pos) lessons.push(pos);
  if (neg) lessons.push(neg);
  if (lessons.length === 1 && day.estimated)
    lessons.push({ text: 'This day is beyond the detailed weather forecast, so it is scored from the season and daylight alone. The rating will sharpen as the forecast comes into range.', effect: 'info' });

  const phase = day.phase.name.toLowerCase();
  let verdict = `${label} day — ${huntability(day.score)}/10. It's the ${phase}`;
  if (!day.estimated && pos) verdict += `, and ${pos.text.charAt(0).toLowerCase() + pos.text.slice(1).replace(/\.$/, '')}`;
  else if (!day.estimated && neg) verdict += `, but ${neg.text.charAt(0).toLowerCase() + neg.text.slice(1).replace(/\.$/, '')}`;
  verdict += '.';

  return { verdict, lessons: lessons.slice(0, 3) };
}
