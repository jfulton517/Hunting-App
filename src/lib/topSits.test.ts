import { describe, expect, it } from 'vitest';
import { bowTips, sitPlan } from './bowTips';
import { DEFAULT_SETTINGS, type Camera, type Deer, type Sighting, type Stand } from './data/types';
import { buildForecast } from './forecast';
import { isMatureSighting } from './maturity';
import { DAY, HOUR, localMidnight } from './time';
import { topSits } from './topSits';
import type { HourWeather } from './weather';

const TZ = 'America/Chicago';
const LAT = 35.93;
const LON = -86.18;
const NOW = Date.UTC(2026, 9, 12, 11); // Oct 12, 6 AM Central: TN archery season

function forecast(windDirDeg = 315) {
  const start = localMidnight(NOW, TZ) - 2 * DAY;
  const hours: HourWeather[] = Array.from({ length: 24 * 10 }, (_, i) => ({ time: start + i * HOUR, tempF: 50, humidity: 70, pressureHpa: 1018, windMph: 7, gustMph: 11, windDirDeg, precipIn: 0, precipProb: 0, snowIn: 0, cloudCover: 40, weatherCode: 2 }));
  const { days } = buildForecast({ lat: LAT, lon: LON, species: 'deer', weather: { timezone: TZ, hours, fetchedAt: NOW }, normals: null, days: 8, now: NOW });
  return { days, wx: new Map(hours.map((h) => [h.time, h])) };
}

// Both stands suit a NW wind; only the field blind's camera sees a mature buck.
const field: Stand = { id: 'field', name: 'Ground Blind - Field', place_id: null, lat: 35.93, lon: -86.18, facing: 'E', winds: ['NW', 'W', 'SW'], kind: 'blind', notes: '' };
const ridge: Stand = { id: 'ridge', name: 'Tree Stand', place_id: null, lat: 35.94, lon: -86.18, facing: 'E', winds: ['NW', 'W', 'SW'], kind: 'stand', notes: '' };
const cams: Camera[] = [
  { id: 'water', name: 'Water Through', place_id: null, stand_id: 'field', lat: null, lon: null, notes: '' },
  { id: 'down', name: 'Down Tree', place_id: null, stand_id: 'ridge', lat: null, lon: null, notes: '' },
];
const buck: Deer = { id: 'b4', name: '4x4', sex: 'buck', description: '', points: 8, age_class: 'mid-age', age_years: 3.5, is_target: false, status: 'active', reference_sighting_id: null };
const young: Deer = { ...buck, id: 'y', name: 'Spike', age_years: 1.5, age_class: 'young' };

function photo(id: string, cam: string, deer: string | null, t: number): Sighting {
  return { id, camera_id: cam, deer_id: deer, taken_at: new Date(t).toISOString(), time_source: 'exif', photo_path: null, kind: 'buck', status: 'confirmed', ai: null, weather: null, notes: '' };
}

describe('top sits for a mature buck', () => {
  const { days, wx } = forecast();
  const settings = { ...DEFAULT_SETTINGS, stateCode: 'TN' as const };
  const eveningOf = (d: number) => days[d].sun.sunset - HOUR;
  const sightings = [
    photo('a', 'water', 'b4', eveningOf(0) - 3 * DAY),
    photo('a2', 'water', 'b4', eveningOf(0) - 3 * DAY + 60_000), // same visit (burst)
    photo('b', 'water', 'b4', eveningOf(0) - 6 * DAY),
    photo('c', 'down', 'y', eveningOf(0) - 2 * DAY), // young buck doesn't count
  ];
  const base = { species: 'deer' as const, days, wx, tz: TZ, stands: [field, ridge], cameras: cams, sightings, deer: [buck, young], hunts: [], settings, prefs: {}, now: NOW };

  it('ranks the stand where a mature buck shows up in daylight first', () => {
    const { sits } = topSits(base);
    expect(sits).toHaveLength(3);
    expect(sits[0].stand?.id).toBe('field');
    expect(sits[0].evidence?.visits).toBe(2); // the burst counts once
    expect(sits[0].reasons.join(' ')).toMatch(/4x4/);
    expect(new Set(sits.map((s) => `${s.dayKey}:${s.window}`)).size).toBe(3);
    expect(sits[0].plan.join(' ')).toMatch(/blind|lane/i);
  });

  it('only counts bucks at or above the mature age', () => {
    const byId = new Map([buck, young].map((d) => [d.id, d]));
    expect(isMatureSighting(sightings[0], byId, 3.5)).toBe(true);
    expect(isMatureSighting(sightings[3], byId, 3.5)).toBe(false);
    expect(isMatureSighting(sightings[0], byId, 4.5)).toBe(false);
  });

  it('keeps an enclosed blind huntable on a marginal wind', () => {
    const se = forecast(135); // SE wind; the blind is set up for NW/W/SW
    const { sits } = topSits({ ...base, days: se.days, wx: se.wx });
    expect(sits.length).toBeGreaterThan(0);
    // A blind contains your scent, so it isn't ruled out on an off wind.
    expect(sits.every((s) => s.windOk)).toBe(true);
    expect(sits.every((s) => !/Wrong wind/.test(s.cautions.join(' ')))).toBe(true);
  });

  it('marks an open stand down on the wrong wind', () => {
    const se = forecast(135);
    const openField: Stand = { ...field, kind: 'stand' }; // same spot, but an open set
    const { sits } = topSits({ ...base, stands: [openField, ridge], days: se.days, wx: se.wx });
    expect(sits.length).toBeGreaterThan(0);
    expect(sits.every((s) => !s.windOk)).toBe(true);
    expect(sits[0].cautions.join(' ')).toMatch(/Wrong wind/);
  });

  it('skips days the season is closed for your weapon', () => {
    const { sits, closedDays, note } = topSits({ ...base, settings: { ...settings, deerWeapon: 'rifle' } });
    expect(sits).toHaveLength(0);
    expect(closedDays).toBeGreaterThan(0);
    expect(note).toMatch(/Closed for rifle/);
  });

  it('works with no stands', () => {
    const { sits } = topSits({ ...base, stands: [] });
    expect(sits.length).toBeGreaterThan(0);
    expect(sits[0].stand).toBeNull();
  });
});

describe('bow tips', () => {
  it('filters by species, phase, methods and skill', () => {
    const rut = bowTips({ species: 'deer', weapon: 'compound', phaseKey: 'seeking', methods: ['rattle', 'decoy'], skill: 'intermediate' });
    expect(rut.some((t) => t.id === 'd-rattle-setup')).toBe(true);
    expect(rut.some((t) => t.id === 'd-rattle-how')).toBe(false); // beginner how-to
    expect(rut.some((t) => t.id === 'd-decoy-buck')).toBe(true);
    const noRattle = bowTips({ species: 'deer', weapon: 'compound', phaseKey: 'seeking', methods: [], skill: 'beginner' });
    expect(noRattle.some((t) => t.method === 'rattle')).toBe(false);
    const rifle = bowTips({ species: 'deer', weapon: 'rifle', phaseKey: 'late', methods: [], skill: 'advanced' });
    expect(rifle.some((t) => t.id === 'r-aim')).toBe(true);
    expect(rifle.some((t) => t.id === 'd-broadside' || t.id === 'd-lanes')).toBe(false); // no archery tips
    const trad = bowTips({ species: 'deer', weapon: 'longbow', phaseKey: 'late', methods: [], skill: 'intermediate' });
    expect(trad.some((t) => t.id === 'tr-range')).toBe(true);
    expect(trad.some((t) => t.id === 'd-draw')).toBe(false); // compound-only "hold at full draw"
    const xbow = bowTips({ species: 'deer', weapon: 'crossbow', phaseKey: 'late', methods: [], skill: 'intermediate' });
    expect(xbow.some((t) => t.id === 'x-cock')).toBe(true);
    expect(xbow.some((t) => t.id === 'd-stop')).toBe(false);
    const ml = bowTips({ species: 'deer', weapon: 'muzzleloader', phaseKey: 'late', methods: [], skill: 'intermediate' });
    expect(ml.some((t) => t.id === 'm-one')).toBe(true);
    const tgun = bowTips({ species: 'turkey', weapon: 'shotgun', phaseKey: 'peakgobble', methods: ['decoy'], skill: 'intermediate' });
    expect(tgun.some((t) => t.id === 'ts-pattern')).toBe(true);
    expect(tgun.some((t) => t.id === 't-blind')).toBe(false);
    const turkey = bowTips({ species: 'turkey', weapon: 'compound', phaseKey: 'peakgobble', methods: ['decoy'], skill: 'intermediate' });
    expect(turkey.some((t) => t.id === 't-decoy-close')).toBe(true);
    expect(turkey.every((t) => t.species === 'turkey')).toBe(true);
  });

  it('builds a sit plan', () => {
    const plan = sitPlan({ species: 'turkey', weapon: 'compound', methods: ['decoy'], phaseKey: 'peakgobble', window: 'am', standKind: 'blind', downwind: null, gunSeason: false, maxShotYards: 20 });
    expect(plan.join(' ')).toMatch(/5–10 yards/);
    const gun = sitPlan({ species: 'deer', weapon: 'compound', methods: ['rattle'], phaseKey: 'seeking', window: 'am', standKind: 'stand', downwind: 'SE', gunSeason: true, maxShotYards: 30 });
    expect(gun.join(' ')).toMatch(/blaze orange/);
    expect(gun[0]).toMatch(/SE/);
    const rifle = sitPlan({ species: 'deer', weapon: 'rifle', methods: [], phaseKey: 'late', window: 'pm', standKind: 'stand', downwind: 'SE', gunSeason: true, maxShotYards: 250 });
    expect(rifle.join(' ')).toMatch(/sightline/);
    expect(rifle.join(' ')).toMatch(/250 yards from a rest/);
    const longbow = sitPlan({ species: 'deer', weapon: 'longbow', methods: [], phaseKey: 'late', window: 'pm', standKind: 'stand', downwind: 'SE', gunSeason: false, maxShotYards: 18 });
    expect(longbow.join(' ')).toMatch(/under 18 yards on a relaxed deer/);
    const tshot = sitPlan({ species: 'turkey', weapon: 'shotgun', methods: ['decoy'], phaseKey: 'peakgobble', window: 'am', standKind: null, downwind: null, gunSeason: false, maxShotYards: 250 });
    expect(tshot[0]).toMatch(/Head-and-neck shot under 40 yards/);
  });
});

describe('top sits for spring turkey', () => {
  it('ranks the setup near a marked roost first in the morning', async () => {
    const { destination } = await import('./geo');
    const NOWT = Date.UTC(2027, 3, 12, 9); // Apr 12, 4 AM Central
    const start = localMidnight(NOWT, TZ) - 2 * DAY;
    const hours: HourWeather[] = Array.from({ length: 24 * 9 }, (_, i) => ({ time: start + i * HOUR, tempF: 55, humidity: 70, pressureHpa: 1018, windMph: 5, gustMph: 8, windDirDeg: 200, precipIn: 0, precipProb: 0, snowIn: 0, cloudCover: 30, weatherCode: 1 }));
    const { days } = buildForecast({ lat: LAT, lon: LON, species: 'turkey', weather: { timezone: TZ, hours, fetchedAt: NOWT }, normals: null, days: 7, now: NOWT });
    const roost: [number, number] = [35.94, -86.18];
    const near = destination(roost[0], roost[1], 180, 150);
    const far = destination(roost[0], roost[1], 180, 1500);
    const ridge: Stand = { id: 'near', name: 'Ridge Blind', place_id: null, lat: near[0], lon: near[1], facing: 'N', winds: ['NW', 'N', 'NE'], kind: 'blind', notes: '' };
    const bottom: Stand = { id: 'far', name: 'Bottom Blind', place_id: null, lat: far[0], lon: far[1], facing: 'N', winds: ['NW', 'N', 'NE'], kind: 'blind', notes: '' };
    const marks = [{ id: 'r', place_id: null, track_id: null, kind: 'roost' as const, lat: roost[0], lon: roost[1], bearing: null, detail: null, note: '', t: new Date(NOWT - DAY).toISOString() }];
    const { sits } = topSits({ species: 'turkey', days, wx: new Map(hours.map((h) => [h.time, h])), tz: TZ, stands: [bottom, ridge], cameras: [], sightings: [], deer: [], hunts: [], settings: { ...DEFAULT_SETTINGS, species: 'turkey' }, prefs: {}, now: NOWT, marks });
    const am = sits.find((s) => s.window === 'am')!;
    expect(am.stand?.id).toBe('near');
    expect(am.reasons.join(' ')).toMatch(/fly-down setup/);
  });
});
