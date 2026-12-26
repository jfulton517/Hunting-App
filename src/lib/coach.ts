// Real-time hunting coach: turns the time, live weather, season phase, stand setup, target
// buck pattern and what the hunter has logged so far into concrete advice — what to do now,
// when to call (and how), whether to stay or move, scent control and attractants.
// Pure functions so the advice is testable and works offline.
import type { Camera, Deer, Hunt, HuntEvent, Sighting, Stand } from './data/types';
import type { Compass8 } from './weather';
import { huntTips as bowTips, isBow, type Skill } from './bowTips';
import type { DeerMethod, TurkeyMethod } from './data/types';
import { isHandBow, WEAPONS, type Weapon } from './weapons';
import { accessAdvice, beddingFactor, cameraTrendFactor, foodFactor, restFactor, thermalFactor, type StandFactor } from './standFactors';
import { angleDiff } from './geo';
import type { DayForecast } from './forecast';
import { distanceM, formatDistance, targetIsDownwind } from './geo';
import type { DeerPattern, TimeBin } from './patterns';
import type { Species } from './scoring';
import type { SeasonPhase } from './season';
import { formatHour, formatTime, HOUR, MINUTE } from './time';
import { compass, compass8, type HourWeather } from './weather';
import { allAroundAdvice, effectiveWinds, standStructure, standWindAdvice, windFit } from './wind';

export type TipCategory = 'now' | 'calling' | 'stand' | 'wind' | 'scent' | 'attractant' | 'safety' | 'decoy' | 'bow';

export interface Tip {
  category: TipCategory;
  text: string;
}

export interface CoachAlert {
  id: string; // stable id so the UI alerts once
  level: 'info' | 'warn' | 'go';
  text: string;
}

export interface CallPlan {
  technique: string;
  steps: string[];
  intervalMin: number;
  /** When to make the next call sequence (null = stay quiet for now) */
  nextAt: number | null;
  quietReason: string | null;
  /** Why this technique and cadence fit the current season phase. */
  seasonNote: string;
}

export interface StandOption {
  stand: Stand;
  /** No problems flagged (wind, scent toward target or bedding, pressure, thermals) */
  ok: boolean;
  windOk: boolean;
  targetSafe: boolean; // scent won't blow toward the target's camera
  nearTargetM: number | null;
  score: number;
  why: string;
  /** Stand factors behind the score (rest, food, thermals, bedding, camera trend) */
  factors: StandFactor[];
}

export interface TimelineItem {
  t: number;
  label: string;
}

export interface CoachAdvice {
  phase: { key: string; label: string };
  headline: string;
  tips: Tip[];
  calling: CallPlan;
  stands: StandOption[]; // ranked for the current hour
  alerts: CoachAlert[];
  timeline: TimelineItem[];
  approach: string | null;
  wind: { deg: number; mph: number } | null;
}

export interface CoachInput {
  species: Species;
  now: number;
  startedAt: number | null; // null = planning (not in the stand yet)
  day: DayForecast;
  wx: Map<number, HourWeather>;
  stand: Stand | null;
  stands: Stand[];
  cameras: Camera[];
  target: { deer: Deer; pattern: DeerPattern } | null;
  events: HuntEvent[];
  tz: string;
  /** What hunters have actually seen from each stand (learned from the hunt log) */
  standStats?: Map<string, { hunts: number; perHour: number; ratio: number }>;
  /** Past hunts (for stand rest / pressure) */
  hunts?: Hunt[];
  /** Trail-cam photos (for activity trends at each stand's camera) */
  sightings?: Sighting[];
  herd?: { density: 'low' | 'medium' | 'high' | null; ratio: 'balanced' | 'doe_heavy' | 'buck_heavy' | null };
  roost?: { dir: Compass8; yards: number | null } | null;
  /** Hunting pressure note (gun season / public land), if any */
  pressureNote?: string | null;
  /** How this hunter hunts (weapon, tactics, experience) */
  profile?: HunterProfile;
}

export interface HunterProfile {
  weapon: Weapon;
  methods: (DeerMethod | TurkeyMethod)[];
  skill: Skill;
  scent: 'basic' | 'thorough';
  maxShotYards: number;
}

const hourOf = (t: number) => Math.floor(t / HOUR) * HOUR;
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.max(1, Math.round(m))} min`);

function wxAt(wx: Map<number, HourWeather>, t: number) {
  return wx.get(hourOf(t)) ?? null;
}

// ------------------------------------------------------------------ hunt phases

function huntPhase(input: CoachInput): { key: string; label: string } {
  const { now, day, species, startedAt } = input;
  const [l0, l1] = day.legal;
  const sr = day.sun.sunrise;
  const ss = day.sun.sunset;
  if (now > l1) return { key: 'walkout', label: 'Walk out' };
  if (startedAt == null) return now < l0 - 90 * MINUTE ? { key: 'prep', label: 'Getting ready' } : { key: 'walkin', label: 'Heading in' };
  if (now - startedAt < 20 * MINUTE && now > l0 - HOUR) return { key: 'settle', label: 'Settling in' };
  if (species === 'turkey') {
    if (now < sr - 15 * MINUTE) return { key: 'roost', label: 'Birds on the roost' };
    if (now < sr + 45 * MINUTE) return { key: 'flydown', label: 'Fly-down' };
    if (now < sr + 3 * HOUR) return { key: 'strut', label: 'Strut zone' };
    if (now < sr + 6 * HOUR) return { key: 'latemorning', label: 'Late morning' };
    if (now < ss - HOUR) return { key: 'afternoon', label: 'Afternoon' };
    return { key: 'flyup', label: 'Heading to roost' };
  }
  if (now < l0) return { key: 'dark', label: 'Before legal light' };
  if (now < sr + 2.5 * HOUR) return { key: 'am', label: 'Morning prime time' };
  if (now < ss - 2.5 * HOUR) return { key: 'midday', label: 'Midday' };
  if (now < ss) return { key: 'pm', label: 'Evening prime time' };
  return { key: 'lastlight', label: 'Last light' };
}

// ------------------------------------------------------------------ calling

const lastEvent = (events: HuntEvent[], kinds: HuntEvent['kind'][]) =>
  events.filter((e) => kinds.includes(e.kind)).reduce<HuntEvent | null>((a, b) => (!a || b.t > a.t ? b : a), null);

/** What to do with a deer in sight, by weapon. */
function deerInSight(prof: HunterProfile | undefined): string[] {
  const w = prof?.weapon;
  if (!w) return ['Don\'t call while he\'s coming your way.', 'If he\'s walking past out of range, a short grunt ("maa") can stop him for a shot.'];
  const yd = prof!.maxShotYards;
  if (w === 'recurve' || w === 'longbow')
    return ["Don't move while he's looking your way. Let him get close, ideally inside 15 yards.", 'Start your draw when his head is down or behind a tree, and shoot in one smooth motion.', 'Only a relaxed deer, broadside or quartering away.'];
  if (isHandBow(w))
    return ['Don\'t call while he\'s coming your way. Get ready to draw when his head goes behind a tree.', `Let him into your lane (under ${yd} yards), draw, then stop him with a mouth "maa" grunt.`, 'Wait for broadside or quartering away, with the near leg forward.'];
  if (w === 'crossbow')
    return ['Ease the crossbow onto the rail or sticks while his head is turned. No draw needed, so keep movement tiny.', `Under ${yd} yards, stop him with a "maa" grunt and aim behind the shoulder.`, 'Fingers below the rail, limbs clear of the stand.'];
  return [
    'Get on your rest (sticks, rail or knee) before he steps into the open.',
    `Wait for him to stand broadside or quartering away under ${yd} yards. A whistle or "maa" stops a walking deer.`,
    w === 'muzzleloader' ? 'One shot: aim behind the shoulder, then reload right away.' : 'Aim behind the front shoulder, a third of the way up, with a safe backstop.',
  ];
}

/** How long to hold calls and stay put after hearing a shot nearby. */
const SHOT_HOLD_MIN = 20;

const shotMinsAgo = (shot: HuntEvent, now: number) => Math.max(1, Math.round((now - shot.t) / MINUTE));

/** Why to hold calling right after a shot, tailored to the quarry. */
function shotCallHold(shot: HuntEvent, now: number, species: 'deer' | 'turkey'): string {
  const mins = shotMinsAgo(shot, now);
  const where = shot.dir ? ` to the ${shot.dir}` : ' nearby';
  return species === 'turkey'
    ? `A shot${where} ${mins} min ago likely shut the birds up. Stay silent 15–20 minutes, then start soft — a spooked gobbler commits better to quiet calling.`
    : `A shot${where} ${mins} min ago put deer on alert. Hold your calls ~${SHOT_HOLD_MIN} min: a pushed deer won't answer, and calling now only gives you away.`;
}

/** How often to run a calling sequence, by rut phase. Aggressive in the rut, sparse early and late. */
function deerCallInterval(key: string): number {
  switch (key) {
    case 'seeking':
    case 'secondrut':
      return 25; // rut: cruising bucks respond, so call often
    case 'prerut':
      return 35;
    case 'peak':
      return 40; // most bucks locked down with does — calling is hit-or-miss
    case 'postrut':
      return 50;
    case 'late':
      return 60; // pressured, wary deer — call rarely
    default:
      return 60; // early season: calling seldom helps and can educate deer
  }
}

/** Why this calling technique and cadence suit the current rut phase. */
function deerCallSeasonNote(key: string): string {
  switch (key) {
    case 'seeking':
    case 'secondrut':
      return 'Rut: bucks are cruising for does and fire up to rattling and grunts, so call aggressively and often.';
    case 'prerut':
      return 'Pre-rut: bucks are starting to respond. Grunt and lightly rattle, but keep it moderate so you don\'t educate them.';
    case 'peak':
      return 'Peak breeding: most bucks are locked down with does, so calling is hit-or-miss. Lean on estrus bleats and call less often.';
    case 'postrut':
      return 'Post-rut: bucks are worn down and wary. Call softly and only now and then.';
    case 'late':
      return 'Late season: pressured deer spook easily. Call rarely, if at all — your stand choice and the food do the work.';
    default:
      return 'Early season: calling seldom helps and can educate deer, so call sparingly and let your setup and the wind do the work.';
  }
}

function deerCalling(input: CoachInput, phaseKey: string, season: SeasonPhase, windMph: number): CallPlan {
  const { now, events, startedAt } = input;
  let technique: string;
  let steps: string[];
  const interval = deerCallInterval(season.key);
  const seasonNote = deerCallSeasonNote(season.key);
  switch (season.key) {
    case 'seeking':
    case 'secondrut':
      technique = 'Aggressive rattling + grunts';
      steps = [
        'Start with 2–3 soft contact grunts, then wait a minute.',
        'Rattle 45–90 seconds: crash antlers, grind, pause, grind again; rake brush and stomp leaves.',
        'Follow with 2–3 grunts or a snort-wheeze, then stay ready. Most bucks come in within 20 minutes, often from downwind.',
      ];
      break;
    case 'prerut':
      technique = 'Light rattling ("tickling") + grunts';
      steps = ['2–3 contact grunts.', 'Tickle antlers 20–30 seconds, as two bucks sparring, not a fight.', 'Wait 20+ minutes with your gun or bow ready.'];
      break;
    case 'peak':
      technique = 'Estrus bleats + tending grunts';
      steps = ['1–2 estrus bleats from a can call.', 'A short series of tending grunts (quick, rhythmic "urp-urp-urp").', 'Rattling is less effective now because bucks are locked down with does.'];
      break;
    case 'postrut':
    case 'late':
      technique = 'Soft doe and fawn bleats';
      steps = ['2 soft doe bleats, or a fawn bleat near food.', 'An occasional soft grunt. Bucks are worn down and wary, so keep it subtle.'];
      break;
    default:
      technique = 'Sparse contact calls';
      steps = ['2–3 soft contact grunts or doe bleats.', 'Too much calling this early educates deer, so less is more.'];
  }
  if (windMph > 15) steps.push('In this wind, call a little louder and more often. Sound doesn\'t carry far.');
  const prof = input.profile;
  if (prof) {
    const m = prof.methods;
    if (!m.includes('rattle') && /rattl/i.test(technique)) {
      technique = m.includes('grunt') ? 'Grunts and bleats (no rattling)' : 'Sit quiet and watch';
      steps = m.includes('grunt')
        ? ['2–3 contact grunts, or a tending-grunt series, every 20–30 minutes.', 'An estrus bleat now and then draws bucks looking for does.', 'You don\'t rattle (Account → How I hunt). Rattling now could pull in bucks that won\'t come to grunts.']
        : ['You don\'t use calls (Account → How I hunt). Stay still, watch downwind, and let your setup do the work.'];
    } else if (!m.includes('grunt') && !m.includes('rattle')) {
      technique = 'Sit quiet and watch';
      steps = ['You don\'t use calls (Account → How I hunt). Stay still and watch the trails and downwind side.'];
    }
    if (prof.skill === 'beginner' && m.includes('grunt')) steps.push('Grunt softly: short, deep "urp" sounds. Too loud at close range spooks deer. Start soft, then louder if nothing shows.');
    if (prof.skill === 'advanced') steps.splice(2);
    if (m.includes('rattle') && /rattl/i.test(technique)) steps.push(`${WEAPONS[prof.weapon].label}: hang the antlers within reach and have it in hand the moment you stop. Bucks often come in fast and downwind.`);
  }

  const visible = lastEvent(events, ['saw_buck', 'saw_target', 'buck_hung_up']);
  if (visible && now - visible.t < 10 * MINUTE) {
    if (visible.kind === 'buck_hung_up')
      return {
        technique: 'Buck hung up',
        steps: [
          'Stop rattling. A single soft grunt or estrus bleat when his head is behind cover.',
          'If he still won\'t come, try a snort-wheeze only if he\'s a mature buck and acting dominant.',
          'Don\'t call while he looks your way. Let him lose interest and circle, and watch downwind.',
        ],
        intervalMin: 5,
        nextAt: null,
        quietReason: 'Call only when he\'s walking away or looking elsewhere.',
        seasonNote,
      };
    return {
      technique: 'Deer in sight',
      steps: deerInSight(input.profile),
      intervalMin: interval,
      nextAt: null,
      quietReason: 'A deer is in sight, so let him come.',
      seasonNote,
    };
  }

  const phaseQuiet =
    phaseKey === 'prep' || phaseKey === 'walkin' || phaseKey === 'walkout'
      ? 'Not calling until you\'re set up in the stand.'
      : phaseKey === 'settle'
        ? 'Let the woods settle for 20 minutes after you climb in.'
        : phaseKey === 'dark'
          ? 'Wait for shooting light before calling.'
          : null;
  const shot = lastEvent(events, ['shot']);
  const shotHold = !phaseQuiet && shot && now - shot.t < SHOT_HOLD_MIN * MINUTE;
  const quiet = phaseQuiet ?? (shotHold ? shotCallHold(shot!, now, 'deer') : null);
  if (shotHold) steps.unshift('A bumped deer may already be slipping past — sit still, scan the trails, and have your weapon up. Save the call for when things settle.');
  const last = lastEvent(events, ['called']);
  let base = last ? last.t + interval * MINUTE : (startedAt ?? now) + 20 * MINUTE;
  if (shot) base = Math.max(base, shot.t + SHOT_HOLD_MIN * MINUTE); // let deer settle after a shot before calling
  return { technique, steps, intervalMin: interval, nextAt: quiet ? null : Math.max(base, now), quietReason: quiet, seasonNote };
}

/** Why the turkey calling approach fits the current breeding/season phase. */
function turkeyCallSeasonNote(key: string): string {
  switch (key) {
    case 'breakup':
      return 'Early spring: toms are still henned up, so be patient and call sparingly — gobbling builds by the day.';
    case 'peakgobble':
      return 'Peak gobbling: breeding is in full swing. Birds are fired up, so be ready at fly-down and answer hot gobblers.';
    case 'nesting':
      return 'Late spring: hens are nesting and leave toms mid-morning, so lonely gobblers hunt and respond best from 9 AM to 1 PM.';
    case 'fall':
      return 'Fall: birds run in flocks and key on food. Scatter a flock and call it back together, or pattern their feeding.';
    default:
      return 'Off-season in most states: use the time to scout and roost birds, and check your local regulations.';
  }
}

function turkeyCalling(input: CoachInput, phaseKey: string, season: SeasonPhase, windMph: number): CallPlan {
  const { now, events, startedAt } = input;
  const seasonNote = turkeyCallSeasonNote(season.key);
  const gobble = lastEvent(events, ['heard_gobble']);
  const recentGobble = gobble && now - gobble.t < 15 * MINUTE;
  let technique: string;
  let steps: string[];
  let interval: number;
  let quiet: string | null = null;
  if (season.key === 'fall') {
    technique = 'Kee-kee runs + assembly yelps';
    steps = ['If you scattered a flock, wait 15–30 minutes and then start.', 'Kee-kee runs (young birds) mixed with 8–12 note assembly yelps.', 'Copy the calls you hear coming back.'];
    interval = 15;
  } else if (phaseKey === 'roost' || phaseKey === 'settle') {
    technique = 'Locate, then soft tree calls';
    steps = ['Before first light, an owl hoot or crow call can shock a gobble so you know where he roosted.', 'Once set up, 2–3 soft tree yelps, then stay quiet until fly-down.', 'Don\'t over-call on the roost, or he may wait for the hen to come to him.'];
    interval = 30;
    if (phaseKey === 'settle') quiet = 'Get settled and quiet. Birds are close at this hour.';
  } else if (phaseKey === 'flydown') {
    technique = 'Fly-down cackle + yelps';
    steps = ['When birds hit the ground, one fly-down cackle (or beat a hat against your leg).', 'Then 5–7 note yelps, matching his excitement.', 'If he gobbles at every call, ease off and make him look for you.'];
    interval = 10;
  } else if (phaseKey === 'latemorning') {
    technique = 'Run-and-gun / strike calling';
    steps = ['Loud cutting and yelping on a box call to strike a lonely gobbler.', 'Call every 10–15 minutes and move 200–300 yards if nothing answers.', 'If one answers, set up quickly before calling again.'];
    interval = 12;
  } else if (phaseKey === 'flyup') {
    technique = 'Quiet: roost him for tomorrow';
    steps = ['Don\'t call birds off the roost area this late. Listen for fly-up gobbles to roost one for tomorrow morning.'];
    interval = 60;
    quiet = 'Roosting time. Listen and don\'t pressure birds near the roost.';
  } else {
    technique = 'Yelps, clucks and purrs';
    steps = ['Soft yelps and clucks, plus purrs and leaf-scratching for realism.', 'Every 15–20 minutes. Patience kills more afternoon birds than calling.'];
    interval = phaseKey === 'afternoon' ? 20 : 15;
  }
  const tBow = input.profile && isBow(input.profile.weapon);
  if (recentGobble && !quiet) {
    steps.unshift(tBow ? 'He gobbled. Answer with a few yelps, then go quiet. Get your bow in hand and an arrow nocked, and switch to a mouth call so your hands are free.' : 'He gobbled. Answer with a few yelps, then go quiet and make him come looking. Get your gun up on your knee now.');
    interval = Math.min(interval, 8);
  }
  const hungUp = lastEvent(events, ['buck_hung_up']);
  if (hungUp && now - hungUp.t < 15 * MINUTE)
    return {
      technique: 'Gobbler hung up',
      steps: ['Stop calling and let him wonder. Purr and scratch leaves softly.', 'Or back out and circle 100+ yards to set up on a new side, then call softly.', 'Obstacles like fences, creeks, and thick brush often stop toms, so set up where he can see easily.'],
      intervalMin: 10,
      nextAt: null,
      quietReason: 'He\'s hung up, so silence often brings him the last 40 yards.',
      seasonNote,
    };
  if (windMph > 12 && !quiet) steps.push('Windy: use a box call (loudest), and hunt sheltered hollows and field edges where birds can hear.');
  if (phaseKey === 'prep' || phaseKey === 'walkin') quiet = 'Get set up before calling. Move quietly, with no lights near the roost.';
  if (phaseKey === 'walkout') quiet = 'Done for the day.';
  const shot = lastEvent(events, ['shot']);
  if (!quiet && shot && now - shot.t < SHOT_HOLD_MIN * MINUTE) quiet = shotCallHold(shot, now, 'turkey');
  const last = lastEvent(events, ['called']);
  let base = last ? last.t + interval * MINUTE : (startedAt ?? now) + 10 * MINUTE;
  if (shot) base = Math.max(base, shot.t + SHOT_HOLD_MIN * MINUTE);
  return { technique, steps, intervalMin: interval, nextAt: quiet ? null : Math.max(base, now), quietReason: quiet, seasonNote };
}

// ------------------------------------------------------------------ stands

function targetCamera(input: CoachInput, bin: TimeBin | null): Camera | null {
  if (!input.target) return null;
  const byId = new Map(input.cameras.map((c) => [c.id, c]));
  const ranked = input.target.pattern.cameras
    .map((pc) => ({ c: byId.get(pc.cameraId), w: pc.n + 2 * pc.daylight + 2 * pc.recent + (bin ? 3 * pc.bins[bin] : 0) }))
    .filter((x) => x.c && (x.c.lat != null || x.c.stand_id))
    .sort((a, b) => b.w - a.w);
  return ranked[0]?.c ?? null;
}

export function rankStands(input: CoachInput, t: number): StandOption[] {
  const w = wxAt(input.wx, t);
  const deg = w && w.windMph >= 2 ? w.windDirDeg : null;
  const dir = deg != null ? compass8(deg) : null;
  const sr = input.day.sun.sunrise;
  const ss = input.day.sun.sunset;
  const bin: TimeBin = t < sr + 2 * HOUR ? 'dawn' : t > ss - 2.5 * HOUR ? 'dusk' : 'midday';
  const cam = targetCamera(input, bin);
  return input.stands
    .map((s) => {
      const fit = windFit(s, deg);
      const windOk = fit !== 'bad';
      const hasCoords = s.lat != null && s.lon != null;
      const targetSafe = !(deg != null && cam && cam.lat != null && hasCoords && targetIsDownwind({ lat: s.lat!, lon: s.lon! }, { lat: cam.lat!, lon: cam.lon! }, deg));
      const near = cam && cam.stand_id === s.id ? 0 : cam && hasCoords ? distanceM(s.lat!, s.lon!, cam.lat!, cam.lon!) : null;
      // A stand set up for this wind beats one that merely works (quartering, or a forgiving blind).
      let score = (fit === 'good' ? 3 : fit === 'bad' ? 0 : 2) + (targetSafe ? 1 : -2);
      if (near != null) score += near < 300 ? 2 : near < 700 ? 1 : 0;
      if (input.species === 'deer' && s.kind === 'blind' && bin === 'midday') score -= 0.2;
      // Learned from the hunt log: stands where hunters actually see more deer rank higher.
      const learned = input.standStats?.get(s.id);
      if (learned) score += Math.max(-1.5, Math.min(1.5, (learned.ratio - 1) * 2));
      const extra: StandFactor[] = [];
      if (input.species === 'deer') {
        for (const fct of [
          beddingFactor(s, deg),
          restFactor(s, input.hunts ?? [], t),
          foodFactor(s.food, input.day.phase.key, bin, w?.tempF ?? null, w?.snowDepthIn ?? 0),
          thermalFactor(s.terrain, t, sr, ss),
          cameraTrendFactor(s, input.cameras, input.sightings ?? [], t),
        ])
          if (fct) extra.push(fct);
      } else {
        const rest = restFactor(s, input.hunts ?? [], t);
        if (rest) extra.push(rest);
      }
      score += extra.reduce((sum, x) => sum + x.delta, 0);
      const windWhy =
        s.all_around && deg != null
          ? allAroundAdvice(deg, s.facing ?? s.bedding ?? null)
          : fit === 'unknown'
            ? deg == null
              ? 'Light and variable wind.'
              : `Set which way ${s.name} faces (Account → Stands & blinds) so the coach can grade the wind for you.`
            : standWindAdvice(standStructure(s), dir!, fit, effectiveWinds(s));
      const why = [
        windWhy,
        input.standStats?.get(s.id) ? `Your hunts here: ${input.standStats.get(s.id)!.perHour.toFixed(1)} seen an hour over ${input.standStats.get(s.id)!.hunts} hunt${input.standStats.get(s.id)!.hunts === 1 ? '' : 's'}.` : '',
        cam && near === 0 && cam.stand_id === s.id ? `Watches ${cam.name}, where your target shows up.` : cam && near != null ? `${formatDistance(near)} from ${cam.name}${targetSafe ? '' : ', but your scent would drift toward it'}.` : '',
        ...extra.filter((x) => x.bad).map((x) => x.text),
        ...extra.filter((x) => !x.bad && x.delta > 0).map((x) => x.text),
      ]
        .filter(Boolean)
        .join(' ');
      const ok = windOk && targetSafe && !extra.some((x) => x.bad && x.delta <= -1);
      return { stand: s, ok, windOk, targetSafe, nearTargetM: near, score, why, factors: extra };
    })
    .sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------ scent, attractants, safety

export function scentTips(species: Species, windMph: number | null): Tip[] {
  if (species === 'turkey')
    return [
      { category: 'scent', text: "Turkeys don't have a useful sense of smell. Their eyesight is the threat. Full camo with face mask and gloves, and sit against a tree wider than your shoulders." },
      { category: 'scent', text: 'Keep movement to a minimum. Raise your gun when his head is behind a tree or his tail fans toward you.' },
    ];
  const tips: Tip[] = [
    { category: 'scent', text: 'Shower with scent-free soap, and keep hunting clothes sealed in a tote. Dress at the truck, not at home.' },
    { category: 'scent', text: 'Wear rubber boots, and don\'t stop for gas or breakfast in your hunting clothes.' },
    { category: 'scent', text: 'Pack layers and walk in slowly. Sweat is the biggest scent source, so dress at the base of the tree.' },
    { category: 'scent', text: 'Scent-elimination spray on boots, pack, and anything you touch. It helps, but nothing beats playing the wind.' },
  ];
  if (windMph != null && windMph < 3) tips.push({ category: 'scent', text: 'Calm air lets scent pool around you. Keep movement and noise to a minimum and check the wind often with a puff bottle or milkweed.' });
  return tips;
}

export function attractantTips(species: Species, season: SeasonPhase): Tip[] {
  const legal = 'Check your state\'s rules first. Baiting, and natural deer-urine scents (because of CWD), are illegal in some states.';
  if (species === 'turkey') {
    if (season.key === 'fall' || season.key === 'off') return [{ category: 'decoy', text: 'Skip decoys in fall. Scatter the flock and call them back together.' }];
    const decoy =
      season.key === 'breakup'
        ? 'Early season: a hen plus a jake decoy draws dominant toms looking for a fight.'
        : season.key === 'peakgobble'
          ? 'Peak breeding: a single hen, or a hen and a strutter, 15–20 yards out where he can see it from a distance.'
          : 'Late season and pressured birds: a single feeding hen, or no decoy. Pressured toms often avoid jake and strutter decoys.';
    return [{ category: 'decoy', text: decoy }, { category: 'safety', text: 'Never carry a decoy or fan in the open without wrapping it in blaze orange.' }];
  }
  const tips: Tip[] = [];
  switch (season.key) {
    case 'early':
    case 'lull':
      tips.push({ category: 'attractant', text: 'Food is king now. Hunt the trails between bedding and acorns or food plots. A mock scrape on a field edge starts working by late October.' });
      tips.push({ category: 'attractant', text: 'Hold off on doe-estrus scent — there are no estrous does yet, so it\'s unnatural this early and can make mature bucks wary. Save it for the seeking and chasing phase.' });
      break;
    case 'prerut':
      tips.push({ category: 'attractant', text: 'Freshen a mock scrape with buck urine or a scrape dripper, and make sure it has an overhanging licking branch. Hang it crosswind of your stand in a shooting lane.' });
      tips.push({ category: 'attractant', text: 'Still a touch early for estrus doe scent — stick with buck urine and curiosity scents now, and switch to estrus once bucks start chasing.' });
      break;
    case 'seeking':
    case 'secondrut':
      tips.push({ category: 'attractant', text: 'Now is the time for estrus doe scent. Drag it on your walk in, then stop the drag 20–30 yards from your stand, crosswind, in a shooting lane.' });
      tips.push({ category: 'attractant', text: 'Hang 2–3 scent wicks upwind or crosswind in shooting lanes. Bucks circle downwind to scent-check, so make sure your shooting lanes cover that side.' });
      break;
    case 'peak':
      tips.push({ category: 'attractant', text: 'Estrus scent still works, but most bucks are locked down with real does, so it\'s less reliable. Hang wicks crosswind and focus on doe bedding and funnels.' });
      break;
    default:
      tips.push({ category: 'attractant', text: 'Late season is about food. Hunt the best remaining food source on cold afternoons. Estrus and other rut scents are a waste now — the breeding is over.' });
  }
  tips.push({ category: 'attractant', text: legal });
  return tips;
}

const SAFETY: Tip[] = [
  { category: 'safety', text: 'Full-body harness connected from the moment you leave the ground. Use a lifeline, and pull up an unloaded gun or bow with a rope.' },
  { category: 'safety', text: 'Tell someone which stand you\'re in and when you\'ll be back.' },
];

// ------------------------------------------------------------------ main

export function coach(input: CoachInput): CoachAdvice {
  const { now, day, species, stand, events } = input;
  const phase = huntPhase(input);
  const season = day.phase;
  const w = wxAt(input.wx, now);
  const wind = w ? { deg: w.windDirDeg, mph: w.windMph } : null;
  const [l0, l1] = day.legal;
  const calling = species === 'deer' ? deerCalling(input, phase.key, season, w?.windMph ?? 5) : turkeyCalling(input, phase.key, season, w?.windMph ?? 5);
  const stands = rankStands(input, now);
  const alerts: CoachAlert[] = [];
  const tips: Tip[] = [];

  // Approach route: walk with the wind in your face so your scent trails behind you.
  const standAccess = stand && species === 'deer' ? accessAdvice(stand, wind && wind.mph >= 2 ? wind.deg : null) : null;
  // Turkeys can't smell you: the approach is about staying unseen and unheard near the roost.
  const turkeyApproach = (() => {
    if (species !== 'turkey') return null;
    if (input.roost) {
      const DEG = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 } as Record<string, number>;
      const from = compass((DEG[input.roost.dir] + 180) % 360);
      return `Birds roost to the ${input.roost.dir}${input.roost.yards ? ` (about ${input.roost.yards} yards)` : ''}. Come in from the ${from} with no light, stay in timber and low ground, and never cross an open field he can see from the roost.`;
    }
    return 'Walk in quietly before first light with no light on, stay in timber and low ground, and keep off open fields and ridgelines where roosted birds can see you.';
  })();
  const approach = turkeyApproach
    ? turkeyApproach
    : standAccess
    ? standAccess
    : wind && wind.mph >= 2
      ? `Wind is from the ${compass(wind.deg)}. Walk in from the ${compass((wind.deg + 180) % 360)} side with the wind in your face, and avoid crossing trails or fields deer will use${species === 'deer' ? ' this morning' : ''}.`
      : 'Light and variable wind: take the quietest route and avoid crossing bedding areas and food sources.';

  // --- current stand vs. wind now and over the next hours
  const current = stand ? stands.find((o) => o.stand.id === stand.id) ?? null : null;
  const best = stands[0] ?? null;
  if (current && species === 'deer') {
    if (!current.windOk || !current.targetSafe) {
      alerts.push({ id: `wrong-wind-${stand!.id}-${hourOf(now)}`, level: 'warn', text: `The wind is wrong for ${stand!.name} right now. ${current.why}` });
      if (best && best.stand.id !== stand!.id && best.windOk)
        tips.push({ category: 'stand', text: `Better option now: ${best.stand.name}. ${best.why}${phase.key === 'am' || phase.key === 'pm' ? ' Moving during prime time is a gamble. Go if you\'re likely to get winded where you are.' : ' Midday is the best time to move.'}` });
    } else if (phase.key !== 'walkout') {
      // Look ahead for a wind shift during legal light.
      for (let t = hourOf(now) + HOUR; t <= Math.min(l1, now + 5 * HOUR); t += HOUR) {
        const opt = rankStands(input, t).find((o) => o.stand.id === stand!.id);
        if (opt && (!opt.windOk || !opt.targetSafe)) {
          const wNext = wxAt(input.wx, t);
          const alt = rankStands(input, t).find((o) => o.windOk && o.targetSafe && o.stand.id !== stand!.id);
          const when = formatHour(t, input.tz);
          alerts.push({
            id: `shift-${stand!.id}-${t}`,
            level: 'warn',
            text: `Wind shifts${wNext ? ` to ${compass(wNext.windDirDeg)}` : ''} around ${when}, which is wrong for ${stand!.name}.${alt ? ` Plan to move to ${alt.stand.name} before then${t > day.sun.sunrise + 2.5 * HOUR && t < day.sun.sunset - 2.5 * HOUR ? ' during the midday lull' : ''}.` : ' Plan your exit, or move downwind of where deer are traveling.'}`,
          });
          break;
        }
      }
    }
  } else if (!stand && best && species === 'deer') {
    tips.push({ category: 'stand', text: `Best stand for this wind: ${best.stand.name}. ${best.why}` });
  }

  // --- phase-specific coaching
  const sr = day.sun.sunrise;
  const ss = day.sun.sunset;
  const majors = day.solunar.filter((p) => p.type === 'major');
  const inMajor = majors.find((p) => now >= p.start && now <= p.end);
  const nextMajor = majors.find((p) => p.start > now && p.start < l1);
  let headline = '';
  const prob = input.target ? input.target.pattern : null;
  switch (phase.key) {
    case 'prep':
      headline = `Get ready. Legal light starts ${formatTime(l0, input.tz)}, so plan to be settled in 20–30 minutes before.`;
      tips.push(...scentTips(species, wind?.mph ?? null));
      break;
    case 'walkin':
      headline = species === 'turkey' ? 'Slip in quietly with no light near the roost. Set up 100–150 yards from where he roosted.' : 'Walk in slowly and quietly. Cool morning air sinks, so your scent rolls downhill on the way in.';
      break;
    case 'settle':
      headline = 'Settle in. Get your gear hung, and range a few landmarks. Stay still and quiet for the first 20 minutes.';
      break;
    case 'dark':
      headline = 'Shooting light is coming. Deer are often already moving back to bed, so listen for footsteps.';
      break;
    case 'am':
      headline =
        now < sr + HOUR
          ? 'Prime time. Most daylight deer movement happens in the next hour. Stay still and scan slowly.'
          : 'Still prime. Bucks often trail does back to bedding late in the morning. Don\'t leave early.';
      tips.push({ category: 'wind', text: 'Thermals flip as the sun warms the ground (about 1–2 hours after sunrise). Scent starts rising, which favors elevated stands and ridge sides.' });
      break;
    case 'midday':
      headline =
        season.key === 'seeking' || season.key === 'peak'
          ? 'Midday in the rut is underrated. Bucks cruise between doe groups from 10 AM to 2 PM. Stay put if you can.'
          : 'Midday lull. This is a good time to move stands, eat, or slip to a pinch point near bedding.';
      tips.push({ category: 'wind', text: 'Midday thermals rise. Scent lifts off the ground, so low stands near hillsides can swirl.' });
      break;
    case 'pm':
      headline = now > ss - HOUR ? 'The last hour is the best hour. Be still, ready, and watching the trails to food.' : 'Evening movement builds toward last light. Deer head from bedding to food.';
      tips.push({ category: 'wind', text: 'As the air cools near sunset, thermals sink again. Low stands by creeks get scent pooling, so watch your downhill side.' });
      break;
    case 'lastlight':
      headline = 'Last legal minutes. Don\'t shoot past legal light. Plan your exit so you don\'t spook deer that are feeding.';
      break;
    case 'walkout':
      if (species === 'turkey') {
        headline = 'Shooting hours are over. Back out quietly, and listen for fly-up gobbles to roost a bird for tomorrow.';
        tips.push({ category: 'stand', text: 'Leave the way you came, away from the roost. An owl hoot or crow call at dusk can make a roosted tom gobble so you know exactly where to set up in the morning; mark it on the map.' });
      } else {
        headline = 'Legal light is over. Wait until deer near you move off, then exit away from food sources and bedding.';
        tips.push({ category: 'stand', text: 'If deer are in the field below you, wait them out, or have someone drive in to pick you up. Bumping deer at the field edge will teach them to avoid that spot.' });
      }
      break;
    case 'roost':
      headline = 'Listen for gobbles. Get set up and still before it gets light. He can see you better than you think.';
      break;
    case 'flydown':
      headline = 'Fly-down time. When he hits the ground, call once or twice, then make him come looking.';
      break;
    case 'strut':
      headline = 'Strut zone hours. Toms are with hens. Patience, soft calling, and a hen decoy work best now.';
      break;
    case 'latemorning':
      headline = 'Late morning: hens drift off to nest, and lonely toms come to calls. This is the best time to strike one.';
      break;
    case 'afternoon':
      headline = 'Afternoon: birds loaf near feeding and dusting areas. Set up there and call sparingly.';
      break;
    case 'flyup':
      headline = 'Birds are heading to roost. Back out quietly and listen for fly-up gobbles to roost one for tomorrow.';
      break;
  }
  if (inMajor) tips.unshift({ category: 'now', text: `A solunar major period is on (until ${formatTime(inMajor.end, input.tz)}). Stay alert.` });
  if (prob && prob.confidence !== 'none' && species === 'deer') {
    const bin: TimeBin = now < sr + 2 * HOUR ? 'dawn' : now > ss - 2.5 * HOUR ? 'dusk' : 'midday';
    const c = prob.time[bin];
    if (c.count > 0) tips.unshift({ category: 'now', text: `${input.target!.deer.name} has shown up at ${bin} ${c.count} time${c.count === 1 ? '' : 's'}.` });
  }

  // --- react to what the hunter logged
  const recent = (k: HuntEvent['kind'][], mins: number) => events.some((e) => k.includes(e.kind) && now - e.t < mins * MINUTE);
  const shotEvt = lastEvent(events, ['shot']);
  if (shotEvt && now - shotEvt.t < 45 * MINUTE) {
    const mins = Math.max(1, Math.round((now - shotEvt.t) / MINUTE));
    const where = shotEvt.dir ? ` to the ${shotEvt.dir}` : ' nearby';
    const watch = shotEvt.dir
      ? ` Deer get pushed away from gunfire, so watch toward the ${shotEvt.dir} — one may be slipping away from it and could cross in front of you.`
      : ' Deer get pushed by gunfire, so stay alert on every side.';
    tips.unshift({ category: 'now', text: `Shot heard${where} ~${mins} min ago. Sit tight and stay ready — don't move for 20–30 minutes.${watch}` });
  }
  const shotCount = events.filter((e) => e.kind === 'shot' && now - e.t < 2 * HOUR).length;
  if (shotCount >= 3)
    tips.push({ category: 'stand', text: `${shotCount} shots nearby in the last couple of hours — that's heavy pressure. Mature deer will likely go nocturnal, so hold tight cover and daylight edges and expect movement to drop off.` });
  if (recent(['bumped'], 30))
    tips.unshift({ category: 'now', text: 'You bumped deer. Stay put and quiet, because they often settle and others keep moving. Note which way they went, and don\'t hunt this stand on the same wind tomorrow.' });
  if (recent(['saw_doe'], 30) && species === 'deer' && ['seeking', 'peak', 'secondrut'].includes(season.key))
    tips.unshift({ category: 'now', text: 'Does moving during the rut: watch their back trail. A buck is often 5–15 minutes behind.' });
  if (recent(['saw_target'], 60))
    tips.unshift({ category: 'now', text: 'Your target is in the area. Stay put through the next prime window, and stay off the call unless he\'s leaving.' });
  if (events.some((e) => e.kind === 'harvest'))
    tips.unshift({ category: 'now', text: 'Mark where he was standing and the last spot you saw him. Wait at least 30 minutes (longer for a questionable hit) before tracking quietly. Open Forecast → Map → 🩸 Track a shot to mark where you shot from, where he stood, which way he ran, and each blood spot with GPS.' });

  // Long sit without action
  if (input.startedAt && now - input.startedAt > 3 * HOUR && !events.some((e) => ['saw_buck', 'saw_doe', 'saw_target', 'heard_gobble', 'saw_turkey'].includes(e.kind)) && phase.key === 'midday')
    tips.push({ category: 'stand', text: 'Slow sit. Use the midday lull to move closer to bedding or a pinch point with a good wind, rather than waiting where nothing\'s moving.' });

  if (input.pressureNote) tips.unshift({ category: 'stand', text: input.pressureNote });
  if (w && species === 'deer') {
    const w3 = wxAt(input.wx, now - 3 * HOUR);
    const shift = w3 && w3.windMph >= 3 && w.windMph >= 3 ? angleDiff(w3.windDirDeg, w.windDirDeg) : 0;
    if (w.gustMph - w.windMph > 12 || shift > 60)
      alerts.push({ id: `swirl-${hourOf(now)}`, level: 'warn', text: `Swirling wind (${shift > 60 ? `shifted ${Math.round(shift)}° in 3 hours` : `gusts to ${Math.round(w.gustMph)} mph`}). Check it often with powder or milkweed, and favor a stand with a backup wind.` });
    if ((w.snowDepthIn ?? 0) >= 1) tips.push({ category: 'now', text: 'Snow on the ground: read fresh tracks on your walk in. Deer burn more energy and feed in daylight, so stay later on afternoon sits.' });
    if (w.weatherCode === 45 || w.weatherCode === 48 || (w.visibilityM != null && w.visibilityM < 1000)) tips.push({ category: 'now', text: 'Fog keeps deer moving later into the morning. Stay put until it lifts.' });
  }
  if (species === 'deer' && input.herd) {
    const { density, ratio } = input.herd;
    if (ratio === 'doe_heavy') tips.push({ category: 'calling', text: "Lots of does here, so bucks don't have to search. Rattling works less; soft grunts and estrus bleats are better, and hunt doe bedding during the rut." });
    if ((ratio === 'balanced' || ratio === 'buck_heavy') && ['prerut', 'seeking', 'peak', 'secondrut'].includes(season.key))
      tips.push({ category: 'calling', text: 'A balanced buck-to-doe ratio means real competition, so rattling and grunting draw bucks well now.' });
    if (density === 'low') tips.push({ category: 'calling', text: 'Low deer numbers: call a little more often, and give each sit time. Bucks may come from farther away.' });
    if (density === 'high') tips.push({ category: 'stand', text: 'Lots of deer means lots of eyes and noses. Extra care on your entry route and with scent pays off.' });
  }
  if (species === 'turkey' && input.roost && ['prep', 'walkin', 'roost', 'settle', 'flydown'].includes(phase.key)) {
    const away = compass((({ N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 } as Record<string, number>)[input.roost.dir] + 180) % 360);
    tips.unshift({
      category: 'now',
      text: `Birds roost to the ${input.roost.dir}${input.roost.yards ? ` about ${input.roost.yards} yards out` : ''}. Set up 100–150 yards from the roost, toward where they go after fly-down, and come in from the ${away} without a light.`,
    });
  }
  if (input.profile) {
    const topics = phase.key === 'prep' || phase.key === 'walkin' ? (['setup', 'gear'] as const) : phase.key === 'walkout' ? (['recovery'] as const) : (['shot', 'calling', 'decoy', 'season'] as const);
    const picked = bowTips({ species, weapon: input.profile.weapon, phaseKey: season.key, methods: input.profile.methods, skill: input.profile.skill }, [...topics]);
    // Rotate through the list over the hunt so the hunter sees different tips.
    const offset = picked.length ? Math.floor(now / (20 * MINUTE)) % picked.length : 0;
    for (let i = 0; i < Math.min(3, picked.length); i++) tips.push({ category: 'bow', text: picked[(offset + i) % picked.length].text });
  }
  tips.push(...attractantTips(species, season));
  if (phase.key !== 'prep') tips.push(...scentTips(species, wind?.mph ?? null).slice(-1));
  tips.push(...SAFETY);

  // --- alerts for key moments (UI alerts once per id)
  const soon = (t: number, mins: number) => t > now && t - now <= mins * MINUTE;
  if (soon(l0, 15)) alerts.push({ id: `legal-${l0}`, level: 'go', text: `Legal shooting light in ${fmtMin((l0 - now) / MINUTE)}.` });
  if (soon(l1, 20)) alerts.push({ id: `legal-end-${l1}`, level: 'info', text: `Legal light ends in ${fmtMin((l1 - now) / MINUTE)}.` });
  if (nextMajor && soon(nextMajor.start, 20)) alerts.push({ id: `major-${nextMajor.start}`, level: 'go', text: `Solunar major period starts in ${fmtMin((nextMajor.start - now) / MINUTE)}. Be ready.` });
  if (calling.nextAt != null && calling.nextAt <= now + 30_000) alerts.push({ id: `call-${calling.nextAt}`, level: 'go', text: `Time to call: ${calling.technique.toLowerCase()}.` });

  // --- timeline
  const timeline: TimelineItem[] = [
    { t: l0, label: 'Legal light' },
    { t: sr, label: 'Sunrise' },
    ...majors.map((p) => ({ t: p.start, label: 'Solunar major starts' })),
    ...(day.morning ? [{ t: day.morning.start, label: 'Best morning window' }] : []),
    ...(day.evening ? [{ t: day.evening.start, label: 'Best evening window' }] : []),
    { t: ss, label: 'Sunset' },
    { t: l1, label: 'Legal light ends' },
  ]
    .filter((x) => x.t > now - 10 * MINUTE)
    .sort((a, b) => a.t - b.t);

  return { phase, headline, tips, calling, stands, alerts, timeline, approach, wind };
}
