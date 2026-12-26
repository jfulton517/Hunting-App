import { describe, expect, it } from 'vitest';
import { coach, rankStands, type CoachInput } from './coach';
import type { HuntEvent, Stand } from './data/types';
import { buildForecast } from './forecast';
import { DAY, HOUR, localMidnight, MINUTE } from './time';
import type { HourWeather } from './weather';

const TZ = 'America/Chicago';
const LAT = 40.1;
const LON = -88.9;

function setup(opts: { date: number; species: 'deer' | 'turkey'; windFor?: (localHour: number) => number }) {
  const start = localMidnight(opts.date, TZ) - 2 * DAY;
  const hours: HourWeather[] = Array.from({ length: 24 * 6 }, (_, i) => {
    const t = start + i * HOUR;
    const lh = ((i % 24) + 24) % 24;
    return { time: t, tempF: 38, humidity: 70, pressureHpa: 1018, windMph: 7, gustMph: 12, windDirDeg: opts.windFor?.(lh) ?? 315, precipIn: 0, precipProb: 0, snowIn: 0, cloudCover: 40, weatherCode: 2 };
  });
  const { days } = buildForecast({ lat: LAT, lon: LON, species: opts.species, weather: { timezone: TZ, hours, fetchedAt: opts.date }, normals: null, days: 2, now: opts.date });
  return { day: days[0], wx: new Map(hours.map((h) => [h.time, h])) };
}

const north: Stand = { id: 'n', name: 'North Ridge', place_id: null, lat: 40.102, lon: -88.9, winds: ['S', 'SW'], kind: 'stand', notes: '' };
const creek: Stand = { id: 'c', name: 'Creek Bottom', place_id: null, lat: 40.098, lon: -88.9, winds: ['NW', 'N'], kind: 'stand', notes: '' };

const base = (over: Partial<CoachInput> & Pick<CoachInput, 'now' | 'day' | 'wx'>): CoachInput => ({
  species: 'deer',
  startedAt: null,
  stand: null,
  stands: [north, creek],
  cameras: [],
  target: null,
  events: [],
  tz: TZ,
  ...over,
});

describe('hunting coach: deer', () => {
  const date = Date.UTC(2026, 10, 8, 18); // Nov 8: seeking & chasing at 40°N
  const { day, wx } = setup({ date, species: 'deer' });
  const sr = day.sun.sunrise;

  it('prepares before dawn with scent control, an approach route and the best stand', () => {
    const a = coach(base({ now: sr - 3 * HOUR, day, wx }));
    expect(a.phase.key).toBe('prep');
    expect(a.tips.some((t) => t.category === 'scent')).toBe(true);
    expect(a.approach).toMatch(/from the NW.*Walk in from the SE/);
    expect(a.stands[0].stand.id).toBe('c'); // NW wind suits Creek Bottom
    expect(a.calling.nextAt).toBeNull();
  });

  it('stays quiet while settling, then schedules rut rattling', () => {
    const started = sr - 40 * MINUTE;
    const settling = coach(base({ now: started + 5 * MINUTE, startedAt: started, stand: creek, day, wx }));
    expect(settling.phase.key).toBe('settle');
    expect(settling.calling.quietReason).toMatch(/settle/);
    const am = coach(base({ now: sr + 30 * MINUTE, startedAt: started, stand: creek, day, wx }));
    expect(am.phase.key).toBe('am');
    expect(am.calling.technique).toMatch(/rattling/i);
    expect(am.calling.nextAt).toBe(sr + 30 * MINUTE); // overdue → call now
    expect(am.alerts.some((x) => x.text.startsWith('Time to call'))).toBe(true);
    const events: HuntEvent[] = [{ t: sr + 30 * MINUTE, kind: 'called' }];
    const later = coach(base({ now: sr + 35 * MINUTE, startedAt: started, stand: creek, day, wx, events }));
    expect(later.calling.nextAt).toBe(sr + 30 * MINUTE + later.calling.intervalMin * MINUTE);
  });

  it('stops calling when a buck hangs up and gives specific advice', () => {
    const now = sr + HOUR;
    const a = coach(base({ now, startedAt: sr - HOUR, stand: creek, day, wx, events: [{ t: now - 2 * MINUTE, kind: 'buck_hung_up' }] }));
    expect(a.calling.technique).toBe('Buck hung up');
    expect(a.calling.nextAt).toBeNull();
  });

  it('warns when the wind is wrong and suggests a better stand', () => {
    const a = coach(base({ now: sr + HOUR, startedAt: sr - HOUR, stand: north, day, wx }));
    expect(a.alerts.some((x) => x.level === 'warn' && /wrong for North Ridge/.test(x.text))).toBe(true);
    expect(a.tips.some((t) => t.category === 'stand' && /Creek Bottom/.test(t.text))).toBe(true);
  });

  it('looks ahead for a wind shift and plans a move', () => {
    const shifting = setup({ date, species: 'deer', windFor: (h) => (h >= 10 ? 200 : 315) });
    const a = coach(base({ now: sr + HOUR, startedAt: sr - HOUR, stand: creek, day: shifting.day, wx: shifting.wx }));
    const shift = a.alerts.find((x) => x.id.startsWith('shift-'));
    expect(shift?.text).toMatch(/Wind shifts to S.*North Ridge/);
  });

  it('gives rut attractant advice with a legality reminder', () => {
    const a = coach(base({ now: sr + HOUR, startedAt: sr - HOUR, stand: creek, day, wx }));
    const att = a.tips.filter((t) => t.category === 'attractant').map((t) => t.text).join(' ');
    expect(att).toMatch(/estrus/i);
    expect(att).toMatch(/illegal in some states/);
  });

  it('keeps scent away from the target buck camera', () => {
    // Camera south-east of Creek Bottom: on a NW wind the hunter's scent drifts SE, right toward it.
    const cam = { id: 'cam', name: 'Scrape Cam', place_id: null, lat: 40.0965, lon: -88.898, notes: '' };
    const pattern = { cameras: [{ cameraId: 'cam', n: 5, daylight: 4, recent: 2, bins: { dawn: 4, midday: 0, dusk: 0, night: 1 } }] } as never;
    const opts = rankStands(base({ now: sr + HOUR, day, wx, cameras: [cam], target: { deer: { id: 'd', name: 'Big 8' } as never, pattern } }), sr + HOUR);
    const creekOpt = opts.find((o) => o.stand.id === 'c')!;
    expect(creekOpt.targetSafe).toBe(false);
    expect(creekOpt.why).toMatch(/scent would drift toward it/);
  });

  it('wraps up after legal light', () => {
    const a = coach(base({ now: day.sun.sunset + HOUR, startedAt: sr - HOUR, stand: creek, day, wx }));
    expect(a.phase.key).toBe('walkout');
  });
});

describe('stand wind fit: blinds are forgiving', () => {
  const date = Date.UTC(2026, 10, 8, 18); // setup() winds blow from NW (315) by default
  const { day, wx } = setup({ date, species: 'deer' });
  const sBlind: Stand = { ...north, id: 'b', name: 'Field Blind', winds: ['SE', 'S', 'SW'], facing: 'S', kind: 'blind' };
  const sOpen: Stand = { ...creek, id: 'o', name: 'Open Set', winds: ['SE', 'S', 'SW'], facing: 'S', kind: 'stand' };

  it('keeps a blind huntable on a wrong wind but flags an open stand', () => {
    const now = day.sun.sunrise + 30 * MINUTE;
    const opts = rankStands(base({ now, day, wx, stands: [sBlind, sOpen] }), now);
    const blind = opts.find((o) => o.stand.id === 'b')!;
    const open = opts.find((o) => o.stand.id === 'o')!;
    expect(blind.windOk).toBe(true);
    expect(blind.why).toMatch(/windows/i);
    expect(open.windOk).toBe(false);
    expect(open.why).toMatch(/wrong wind/i);
  });
});

describe('season-aligned calling & scent', () => {
  const callingAt = (date: number) => {
    const { day, wx } = setup({ date, species: 'deer' });
    const sr = day.sun.sunrise;
    return coach(base({ now: sr + 30 * MINUTE, startedAt: sr - HOUR, stand: null, day, wx }));
  };

  it('calls aggressively and often during the rut', () => {
    const a = callingAt(Date.UTC(2026, 10, 8, 18)); // Nov 8 @ 40°N: seeking & chasing
    expect(a.calling.technique).toMatch(/rattl/i);
    expect(a.calling.intervalMin).toBeLessThanOrEqual(30);
    expect(a.calling.seasonNote).toMatch(/rut/i);
    // Estrus doe scent is the right call now.
    expect(a.tips.some((t) => /estrus/i.test(t.text) && /drag|now is the time/i.test(t.text))).toBe(true);
  });

  it('calls sparingly late season and drops estrus scent', () => {
    const a = callingAt(Date.UTC(2027, 0, 6, 18)); // early Jan @ 40°N: late season
    expect(a.calling.intervalMin).toBeGreaterThanOrEqual(50);
    expect(a.calling.seasonNote).toMatch(/late|rarely|spook/i);
    // No "drag estrus on your way in" suggestion; breeding is over.
    expect(a.tips.some((t) => /drag estrus|now is the time for estrus/i.test(t.text))).toBe(false);
    expect(a.tips.some((t) => /food/i.test(t.text))).toBe(true);
  });

  it('warns against doe-estrus scent too early in the season', () => {
    const a = callingAt(Date.UTC(2026, 9, 1, 18)); // Oct 1 @ 40°N: early season
    expect(a.tips.some((t) => /estrus/i.test(t.text) && /hold off|early|wary/i.test(t.text))).toBe(true);
    // And it should not be telling you to drag estrus yet.
    expect(a.tips.some((t) => /now is the time for estrus/i.test(t.text))).toBe(false);
  });
});

describe('hunting coach: spring turkey', () => {
  const date = Date.UTC(2026, 3, 20, 17);
  const { day, wx } = setup({ date, species: 'turkey' });
  const sr = day.sun.sunrise;

  it('walks through roost, fly-down and late-morning calling', () => {
    const started = sr - HOUR;
    const roost = coach(base({ species: 'turkey', now: sr - 30 * MINUTE, startedAt: started, day, wx }));
    expect(roost.phase.key).toBe('roost');
    expect(roost.calling.technique).toMatch(/tree calls/);
    const fly = coach(base({ species: 'turkey', now: sr + 10 * MINUTE, startedAt: started, day, wx }));
    expect(fly.calling.technique).toMatch(/Fly-down cackle/);
    const late = coach(base({ species: 'turkey', now: sr + 4 * HOUR, startedAt: started, day, wx }));
    expect(late.calling.technique).toMatch(/Run-and-gun/);
    expect(late.tips.some((t) => t.category === 'decoy')).toBe(true);
  });

  it('reacts to a gobble', () => {
    const now = sr + HOUR;
    const a = coach(base({ species: 'turkey', now, startedAt: sr - HOUR, day, wx, events: [{ t: now - 3 * MINUTE, kind: 'heard_gobble' }] }));
    expect(a.calling.steps[0]).toMatch(/He gobbled/);
    expect(a.calling.intervalMin).toBeLessThanOrEqual(8);
  });
});

describe('stand facing direction', () => {
  it('works out good winds from the direction a stand faces', async () => {
    const { windsForFacing } = await import('./wind');
    expect(windsForFacing('N')).toEqual(['NW', 'N', 'NE']);
    expect(windsForFacing('E')).toEqual(['NE', 'E', 'SE']);
  });
});

describe('learning from the hunt log', () => {
  it('ranks a stand higher when hunters see more deer there', () => {
    const date = Date.UTC(2026, 10, 8, 18);
    const { day, wx } = setup({ date, species: 'deer', windFor: () => 90 }); // E wind: neither stand's listed winds
    const a = { ...north, id: 'a', name: 'A', winds: [] as never[] };
    const b = { ...creek, id: 'b', name: 'B', winds: [] as never[] };
    const without = rankStands(base({ now: day.sun.sunrise + HOUR, day, wx, stands: [a, b] }), day.sun.sunrise + HOUR);
    const learned = rankStands(base({ now: day.sun.sunrise + HOUR, day, wx, stands: [a, b], standStats: new Map([['b', { hunts: 6, perHour: 3, ratio: 1.6 }]]) }), day.sun.sunrise + HOUR);
    expect(without[0].stand.id).toBe('a');
    expect(learned[0].stand.id).toBe('b');
    expect(learned[0].why).toMatch(/Your hunts here: 3\.0 seen an hour over 6 hunts/);
  });
});

describe('hunting coach: turkey wording', () => {
  it('never talks about deer when turkey hunting', () => {
    const date = Date.UTC(2027, 3, 12, 23, 30); // after sunset in April
    const { day, wx } = setup({ date, species: 'turkey' });
    const a = coach(base({ species: 'turkey', now: day.sun.sunset + 60 * MINUTE, day, wx, roost: { dir: 'NE', yards: 250 } }));
    const text = [a.headline, a.approach ?? '', ...a.tips.map((t) => t.text)].join(' ');
    expect(a.phase.key).toBe('walkout');
    expect(a.headline).toMatch(/roost a bird for tomorrow/);
    expect(a.approach).toMatch(/Come in from the SW/);
    expect(text).not.toMatch(/\bdeer\b/i);
  });
});

describe('hunting coach: turkey wording in every phase', () => {
  it('has no deer, buck or scent advice from prep to walk-out', () => {
    const date = Date.UTC(2027, 3, 12, 15);
    const { day, wx } = setup({ date, species: 'turkey' });
    const sr = day.sun.sunrise;
    const times = [-3 * HOUR, -60 * MINUTE, -20 * MINUTE, 10 * MINUTE, 2 * HOUR, 4 * HOUR, 7 * HOUR, day.sun.sunset - sr - 30 * MINUTE, day.sun.sunset - sr + 30 * MINUTE];
    for (const dt of times) {
      for (const started of [null, sr - 70 * MINUTE]) {
        const now = sr + dt;
        const a = coach(base({ species: 'turkey', now, startedAt: started != null && started < now ? started : null, day, wx, stand: north, profile: { weapon: 'shotgun', methods: ['box', 'decoy'], skill: 'beginner', scent: 'basic', maxShotYards: 40 } }));
        const text = [a.headline, a.approach ?? '', a.calling.technique, ...a.calling.steps, ...a.tips.map((t) => t.text), ...a.alerts.map((x) => x.text)].join(' ');
        expect(text, `${a.phase.key} at ${dt / MINUTE} min`).not.toMatch(/\b(deer|bucks?|does|rattl\w*|scent wick|bedding)\b/i);
      }
    }
  });
});

describe('reacting to shots heard during a hunt', () => {
  const date = Date.UTC(2026, 10, 8, 18);
  const { day, wx } = setup({ date, species: 'deer' });
  const sr = day.sun.sunrise;
  const started = sr - 40 * MINUTE;

  it('holds calling and tells you to sit tight, watching the direction the shot came from', () => {
    const now = sr + 60 * MINUTE;
    const events: HuntEvent[] = [{ t: now - 5 * MINUTE, kind: 'shot', dir: 'SW' }];
    const a = coach(base({ now, startedAt: started, stand: creek, day, wx, events }));
    expect(a.calling.quietReason).toMatch(/shot/i);
    expect(a.calling.nextAt).toBeNull();
    expect(a.tips.some((t) => t.category === 'now' && /shot heard/i.test(t.text) && /SW/.test(t.text))).toBe(true);
  });

  it('resumes the normal cadence once the shot is old news', () => {
    const now = sr + 60 * MINUTE;
    const events: HuntEvent[] = [{ t: now - 40 * MINUTE, kind: 'shot', dir: 'SW' }];
    const a = coach(base({ now, startedAt: started, stand: creek, day, wx, events }));
    expect(a.calling.quietReason).toBeNull();
    expect(a.calling.nextAt).not.toBeNull();
  });

  it('flags heavy pressure after several shots', () => {
    const now = sr + 60 * MINUTE;
    const events: HuntEvent[] = [-50, -35, -20].map((m) => ({ t: now + m * MINUTE, kind: 'shot' as const }));
    const a = coach(base({ now, startedAt: started, stand: creek, day, wx, events }));
    expect(a.tips.some((t) => /heavy pressure/i.test(t.text))).toBe(true);
  });
});
