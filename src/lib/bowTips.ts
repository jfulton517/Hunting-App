// Weapon-specific hunting know-how (compound, traditional, crossbow, rifle, muzzleloader,
// shotgun) for whitetails and spring turkeys: shot placement, setup, decoys,
// calling with a bow, gear and recovery. Tips are picked to fit the season phase, time of
// day, the hunter's methods and experience, so the coach shows what matters right now.
import type { DeerMethod, TurkeyMethod } from './data/types';
import type { Species } from './scoring';
import { isArchery, WEAPONS, type Weapon } from './weapons';

export type BowTopic = 'shot' | 'setup' | 'calling' | 'decoy' | 'gear' | 'recovery' | 'season' | 'practice';
export type Skill = 'beginner' | 'intermediate' | 'advanced';

export interface BowTip {
  id: string;
  species: Species;
  topic: BowTopic;
  text: string;
  /** Season phase keys this tip applies to (any when omitted) */
  phases?: string[];
  /** Only for hunters who use this method */
  method?: DeerMethod | TurkeyMethod;
  /** Only for these experience levels (all when omitted) */
  skills?: Skill[];
  /** Weapons this tip is for (all archery weapons when omitted) */
  weapons?: Weapon[];
}

export const TOPIC_NAME: Record<BowTopic, string> = {
  shot: 'Shot placement',
  setup: 'Setup',
  calling: 'Calling',
  decoy: 'Decoys',
  gear: 'Gear',
  recovery: 'After the shot',
  season: 'This time of year',
  practice: 'Practice',
};

const RUT = ['seeking', 'peak', 'secondrut'];

export const BOW_TIPS: BowTip[] = [
  // ---------------------------------------------------------------- whitetail: shot
  { id: 'd-broadside', species: 'deer', topic: 'shot', text: 'Take broadside or quartering-away shots only. Wait for the near front leg to step forward, which opens the heart-lung pocket behind the shoulder.' },
  { id: 'd-quarter', species: 'deer', topic: 'shot', text: 'Quartering away: aim for the far-side front leg (the opposite "armpit"), not behind the near shoulder. That angles the arrow through both lungs.' },
  { id: 'd-elevated', species: 'deer', topic: 'shot', text: 'From a tree stand, pick the exit point too. The closer the deer, the steeper the angle, so aim a little higher on the near side to come out low behind the far leg.' },
  { id: 'd-noshot', species: 'deer', topic: 'shot', text: 'Pass on facing-you, quartering-to, straight-down and running shots with a bow. A patient 15-minute wait usually gives a better angle.' },
  { id: 'd-stop', weapons: ['compound', 'recurve', 'longbow'], species: 'deer', topic: 'shot', text: 'Draw first, then stop a walking buck in your lane with a mouth "maa" grunt. He usually stops for only a second or two, so be ready to shoot.' },
  { id: 'd-draw', weapons: ['compound'], species: 'deer', topic: 'shot', text: "Draw when his head is behind a tree or he's looking away, and before he steps into the lane. Practice holding at full draw for 30 seconds or more." },
  { id: 'd-range', species: 'deer', topic: 'shot', text: 'Range 3–4 landmarks as soon as you settle in, and know your 20- and 30-yard marks in each lane. Misjudged distance causes most misses.', skills: ['beginner', 'intermediate'] },
  { id: 'd-jump', species: 'deer', topic: 'shot', text: 'An alert deer drops to load its legs when it hears the shot ("jumping the string"). On a nervous deer past 20 yards, aim at the lower third of the chest.', skills: ['intermediate', 'advanced'] },

  // ---------------------------------------------------------------- whitetail: setup
  { id: 'd-lanes', species: 'deer', topic: 'setup', text: 'Cut 2–3 shooting lanes on the downwind side of the trail. Bucks circle downwind to scent-check, especially when you call or use scent.' },
  { id: 'd-height', species: 'deer', topic: 'setup', text: 'Hang stands 18–22 feet up with a tree or limbs behind you to break your outline. In a blind, sit back from the window in the dark and brush it in well.' },
  { id: 'd-close', species: 'deer', topic: 'setup', text: 'Set up for a 15–25 yard shot on the trail you expect, not right on it. Too close and he will see you draw.' },
  { id: 'd-blind-bow', weapons: ['compound', 'recurve', 'longbow'], species: 'deer', topic: 'setup', text: 'Ground blind for bow: open only the windows you will shoot through, wear black, and brace your elbow so you can draw slowly without the limbs hitting the blind.' },
  { id: 'd-entry', species: 'deer', topic: 'setup', text: 'Mature bucks are patterned by your entry and exit more than by your stand. Use creek beds and low ground to slip in, and never walk through bedding to reach a stand.' },
  { id: 'd-midday-rut', species: 'deer', topic: 'setup', text: 'In the rut, all-day sits near doe bedding areas and funnels pay off for bow hunters. Mature bucks cruise from 10 AM to 2 PM looking for does.', phases: RUT },
  { id: 'd-pinch', species: 'deer', topic: 'setup', text: 'Pinch points such as creek crossings, fence gaps and the narrow neck between two thickets bring cruising bucks into bow range.', phases: ['prerut', ...RUT] },

  // ---------------------------------------------------------------- whitetail: calling & decoys
  { id: 'd-rattle-setup', species: 'deer', topic: 'calling', method: 'rattle', text: 'Rattle with the wind at your back facing cover, and a shooting lane on your downwind side. Responding bucks circle there to scent-check, so be ready before you finish.' },
  { id: 'd-rattle-how', species: 'deer', topic: 'calling', method: 'rattle', skills: ['beginner'], text: 'Rattling sequence: 2–3 grunts, then 30–60 seconds of crashing and grinding antlers with breaks, raking brush, and stomping leaves. Hang the antlers up and grab your bow right away.' },
  { id: 'd-rattle-hang', species: 'deer', topic: 'calling', method: 'rattle', text: 'Hang your bow where you can reach it without standing, so you can trade antlers for the bow with minimal movement when a buck comes in fast.' },
  { id: 'd-grunt-blind', species: 'deer', topic: 'calling', method: 'grunt', text: 'Grunt only at bucks that are walking away or out of range. Calling at a buck that is coming to you makes him look for the source, often right at you.' },
  { id: 'd-decoy-buck', species: 'deer', topic: 'decoy', method: 'decoy', phases: ['prerut', ...RUT], text: 'Buck decoy: put it 15–20 yards out, crosswind, facing you. Bucks usually approach a buck decoy head-on, so he will end up broadside or quartering away in front of you.' },
  { id: 'd-decoy-doe', species: 'deer', topic: 'decoy', method: 'decoy', phases: ['prerut', ...RUT], text: 'Doe decoy: face it away from you. Bucks come in behind a doe, which puts him quartering away at your stand.' },
  { id: 'd-decoy-scent', species: 'deer', topic: 'decoy', method: 'decoy', text: 'Handle decoys with rubber gloves and put a scent wick on the decoy, not on you. Set it where approaching deer can see it from a distance.' },
  { id: 'd-mock', species: 'deer', topic: 'calling', method: 'mock_scrape', phases: ['early', 'lull', 'prerut'], text: 'A mock scrape 20 yards from your stand, in your best shooting lane, stops a passing buck for a broadside shot.' },

  // ---------------------------------------------------------------- whitetail: season
  { id: 'd-early', species: 'deer', topic: 'season', phases: ['early', 'lull'], text: 'Early season: hunt evenings over food (acorns, beans, plots) close to bedding. Keep morning sits for low-impact stands where you will not bump deer off food.' },
  { id: 'd-late', species: 'deer', topic: 'season', phases: ['postrut', 'late'], text: 'Late season: cold afternoons over the best food left. Deer are wary and pressured, so a well-brushed ground blind on the field edge beats a stand they have seen all season.' },
  { id: 'd-second', species: 'deer', topic: 'season', phases: ['secondrut'], text: 'Second rut: young does come into heat, and mature bucks check food sources for them. Evening sits on the food with a doe bleat are a good bet.' },
  { id: 'd-cold', species: 'deer', topic: 'gear', text: 'Bow hunting in the cold: practice in your full hunting layers, keep the bow arm and string clear of bulky sleeves, and use a release with a strap you can feel through gloves.' },

  // ---------------------------------------------------------------- whitetail: gear & practice
  { id: 'd-heads', species: 'deer', topic: 'gear', text: 'Shoot your broadheads before the season, not just field points. Fixed blades can fly differently. Put a fresh, sharp head on before each hunt.' },
  { id: 'd-quiet', species: 'deer', topic: 'gear', text: 'Make sure everything is quiet: bow silencers, a felt-lined arrow rest, a quiet quiver, and a pull-up rope that will not slap the tree. Mature bucks pick up metal clicks.' },
  { id: 'd-practice-elev', weapons: ['compound', 'recurve', 'longbow'], species: 'deer', topic: 'practice', text: 'Practice from a stand at your hunting height, sitting and standing, at 10–30 yards. Bend at the waist rather than dropping your bow arm.' },
  { id: 'd-practice-one', species: 'deer', topic: 'practice', skills: ['beginner', 'intermediate'], text: 'The first cold shot of the day is the one that counts. Shoot one arrow from a cold start daily before the season to see where it really goes.' },

  // ---------------------------------------------------------------- whitetail: recovery
  { id: 'd-watch', species: 'deer', topic: 'recovery', text: 'After the shot: watch and listen until he is out of sight, mark the last spot you saw him and where he stood, and stay put.' },
  { id: 'd-wait', species: 'deer', topic: 'recovery', text: 'Read the arrow and blood. Bright, frothy blood means lungs: wait 30–60 minutes. Dark red means liver: wait 3–4 hours. Green or brown with food means a gut hit: wait 8–12 hours. When in doubt, back out quietly.' },
  { id: 'd-track', species: 'deer', topic: 'recovery', skills: ['beginner', 'intermediate'], text: 'Track with a partner. One person stays on the last blood while the other searches ahead. Mark the blood trail with tissue or tape, and check where he bedded.' },

  // ---------------------------------------------------------------- turkey: setup
  { id: 't-blind', species: 'turkey', topic: 'setup', text: 'Bow hunt turkeys from a pop-up ground blind with a black interior. Wear black, including your face mask and gloves, so you disappear in the shadow. Keep the back windows closed so you are never silhouetted.' },
  { id: 't-windows', weapons: ['compound', 'recurve', 'longbow'], species: 'turkey', topic: 'setup', text: 'Open just the shooting windows at bow height from your seat, and leave the shoot-through mesh up if you can. A low seat or stool without arms lets you draw quietly.' },
  { id: 't-blind-place', species: 'turkey', topic: 'setup', text: 'Set the blind where toms want to strut: field edges, open logging roads, or near the roost route. Turkeys usually ignore a new blind, but brush it in where you can.' },
  { id: 't-sit', species: 'turkey', topic: 'setup', text: 'Bow hunters should sit through the late morning. Toms that leave hens around 9–11 AM often wander back to the strut zone where your blind sits.', phases: ['peakgobble', 'nesting'] },

  // ---------------------------------------------------------------- turkey: decoys
  { id: 't-decoy-close', species: 'turkey', topic: 'decoy', method: 'decoy', text: 'Decoys go 5–10 yards from the blind for a bow, not 20. A tom that commits to the decoy will strut right in front of your window.' },
  { id: 't-decoy-face', species: 'turkey', topic: 'decoy', method: 'decoy', text: 'Face a jake or strutter decoy toward the blind. A gobbler confronts it face to face, which turns his back to you and gives a shot as he struts.' },
  { id: 't-decoy-hen', species: 'turkey', topic: 'decoy', method: 'decoy', phases: ['nesting'], text: 'Late spring or pressured birds: use a single feeding hen decoy. Dominant decoys can spook toms that have been beaten up or pressured.' },

  // ---------------------------------------------------------------- turkey: shot
  { id: 't-vitals', species: 'turkey', topic: 'shot', text: "A turkey's vitals are only about the size of a baseball, and they sit higher and further forward than many expect. Broadside, aim at the wing butt (where the wing joins the body), in line with the legs." },
  { id: 't-away', species: 'turkey', topic: 'shot', text: 'Strutting and facing away: aim at the vent (just under the tail fan). The arrow breaks the spine or goes through the vitals and anchors him.' },
  { id: 't-toward', species: 'turkey', topic: 'shot', text: 'Facing you, standing upright: aim at the base of the beard. Strutting toward you: wait, because the fan and puffed feathers hide the vitals.' },
  { id: 't-draw', weapons: ['compound', 'recurve', 'longbow'], species: 'turkey', topic: 'shot', text: 'Draw when his fan blocks his view: strutting and facing away, or with his head behind the decoy. Turkeys catch the smallest movement.' },
  { id: 't-head', species: 'turkey', topic: 'shot', skills: ['intermediate', 'advanced'], text: 'Head and neck shots with guillotine-style broadheads only at very close range on a still bird, and only where legal. Body shots are more forgiving.' },
  { id: 't-anchor', species: 'turkey', topic: 'shot', text: 'Turkeys can run or fly a long way when hit. A spine shot or broken legs anchor him; a body shot alone may not, so aim for the vitals and spine together.' },

  // ---------------------------------------------------------------- turkey: calling with a bow
  { id: 't-mouth', species: 'turkey', topic: 'calling', text: 'A mouth (diaphragm) call keeps both hands free to draw. If you use a box or slate, set it down before he is in sight.' },
  { id: 't-quiet', species: 'turkey', topic: 'calling', text: 'Once he is in sight, stop calling or switch to soft purrs and clucks. Let him look for the decoy, not for you.' },
  { id: 't-strike', species: 'turkey', topic: 'calling', method: 'run_gun', text: 'Run and gun with a bow is hard. Strike a bird with loud calls, then set up the blind or a natural ground blind in front of him rather than calling him into the open.' },
  { id: 't-locate', species: 'turkey', topic: 'calling', method: 'locator', text: 'Roost birds the evening before with an owl hoot at dusk, then set the blind 100–150 yards away, between the roost and where he struts.' },
  { id: 't-calls-how', species: 'turkey', topic: 'calling', skills: ['beginner'], text: 'Start with soft tree yelps at first light, a fly-down cackle when birds hit the ground, then 5–7 note yelps every 10–15 minutes. Match his excitement, and do not over-call.' },

  // ---------------------------------------------------------------- turkey: gear, practice, recovery
  { id: 't-heads', species: 'turkey', topic: 'gear', text: 'Use a wide-cutting mechanical or turkey-specific broadhead to put him down fast. A lighter draw weight is fine, but practice with the exact arrow and head you will hunt with.' },
  { id: 't-practice', species: 'turkey', topic: 'practice', text: 'Practice inside the blind from your seat at 5–20 yards, at a turkey target with the vitals marked. Shooting sitting or kneeling feels very different from standing.' },
  { id: 't-recover', species: 'turkey', topic: 'recovery', text: 'After the shot, watch where he goes. If he is down and flopping, get to him quickly and pin him down. If he runs or flies off, mark the spot, look for feathers and blood, and give him 30 minutes before following.' },
  // ---------------------------------------------------------------- compound specifics
  { id: 'c-pins', species: 'deer', topic: 'gear', weapons: ['compound'], text: 'Check your pins and peep in low light before the season. A lighted pin or a single-pin slider helps in the last minutes of legal light.' },
  { id: 'c-cold', species: 'deer', topic: 'practice', weapons: ['compound'], text: 'Draw weight feels heavier after a long, cold sit. Practice drawing seated and cold, or drop a few pounds for late season.' },
  { id: 'c-range', species: 'deer', topic: 'shot', weapons: ['compound', 'crossbow'], text: 'Use an angle-compensating rangefinder from a tree stand. Range the deer if there is time, or range landmarks when you settle in.' },

  // ---------------------------------------------------------------- traditional (recurve, longbow)
  { id: 'tr-range', species: 'deer', topic: 'shot', weapons: ['recurve', 'longbow'], text: 'Keep shots to 20 yards or less, ideally 10–15. Hang stands and blinds closer to the trail than you would for a compound.' },
  { id: 'tr-draw', species: 'deer', topic: 'shot', weapons: ['recurve', 'longbow'], text: "Draw and shoot in one smooth motion; don't try to hold. Start the draw when his head is down or behind cover." },
  { id: 'tr-alert', species: 'deer', topic: 'shot', weapons: ['recurve', 'longbow'], text: 'Pass on alert or nervous deer. Traditional arrows are slower, so a tense deer can drop and move before the arrow gets there. Wait for a relaxed, feeding deer.' },
  { id: 'tr-arrows', species: 'deer', topic: 'gear', weapons: ['recurve', 'longbow'], text: 'Heavy arrows with high front-of-center weight and a razor-sharp two-blade or single-bevel broadhead give the best penetration from a traditional bow.' },
  { id: 'tr-practice', species: 'deer', topic: 'practice', weapons: ['recurve', 'longbow'], text: 'Shoot a few arrows every day; instinctive shooting depends on repetition. Practice from the stand at real hunting angles, and seated for blinds.' },
  { id: 'tr-quiet', species: 'deer', topic: 'gear', weapons: ['recurve', 'longbow'], text: 'Add string silencers and a quiet quiver, and keep the limbs clear of branches and blind walls. You may need to cant the bow in a blind.' },
  { id: 'tr-turkey', species: 'turkey', topic: 'setup', weapons: ['recurve', 'longbow'], text: 'Turkeys with a traditional bow: a blind is a must, decoys 5–8 yards out, and wait for a strutting tom facing away so his fan hides your draw.' },

  // ---------------------------------------------------------------- crossbow
  { id: 'x-cock', species: 'deer', topic: 'setup', weapons: ['crossbow'], text: 'Never climb with a cocked crossbow. Pull it up uncocked with a rope, cock it in the stand, and uncock by shooting a discharge bolt into the ground or a target at the end of the hunt.' },
  { id: 'x-limbs', species: 'deer', topic: 'setup', weapons: ['crossbow'], text: 'Check limb clearance before every shot: the limbs must clear the stand rail, branches and blind walls.' },
  { id: 'x-rest', species: 'deer', topic: 'shot', weapons: ['crossbow'], text: 'No drawing means less movement, but raise it slowly. Rest it on the shooting rail or sticks, and keep your fingers below the rail, clear of the string.' },
  { id: 'x-range', species: 'deer', topic: 'shot', weapons: ['crossbow'], text: 'Keep shots at 40 yards or less. Past that, arrow drop and the deer reacting to the sound grow quickly.' },
  { id: 'x-turkey', species: 'turkey', topic: 'shot', weapons: ['crossbow'], text: 'Rest the crossbow on sticks pointed at the decoy before he arrives. Aim at the wing butt broadside, or the vent when he struts facing away.' },

  // ---------------------------------------------------------------- rifle (deer)
  { id: 'r-aim', species: 'deer', topic: 'shot', weapons: ['rifle'], text: 'Aim tight behind the front shoulder, a third of the way up: heart and lungs. Skip head and neck shots; a near miss there wounds instead of kills.' },
  { id: 'r-rest', species: 'deer', topic: 'shot', weapons: ['rifle', 'muzzleloader', 'shotgun'], text: 'Shoot from a rest every time: shooting sticks, a bipod, or a pack on the stand rail. Most misses come from off-hand shots.' },
  { id: 'r-stop', species: 'deer', topic: 'shot', weapons: ['rifle', 'muzzleloader', 'shotgun'], text: "Wait for a standing, broadside or quartering-away deer. A whistle or a mouth 'maa' grunt usually stops a walking deer for a second." },
  { id: 'r-sightlines', species: 'deer', topic: 'setup', weapons: ['rifle'], text: 'Pick stands with long sightlines: field edges, cutovers, power lines and long hollows, so you see deer coming from 200+ yards away.' },
  { id: 'r-backstop', species: 'deer', topic: 'setup', weapons: ['rifle', 'muzzleloader', 'shotgun'], text: 'Know your backstop. Never shoot at a deer on a skyline or toward houses, roads, livestock or other hunters.' },
  { id: 'r-zero', species: 'deer', topic: 'gear', weapons: ['rifle'], text: 'Confirm your zero at 100 yards before the season, and again if the scope gets bumped. Hunt with a controlled-expansion deer bullet.' },
  { id: 'r-practice', species: 'deer', topic: 'practice', weapons: ['rifle'], text: 'Practice from field positions (sitting with sticks, kneeling, from the stand) at 100–200 yards, not just from a bench.' },
  { id: 'g-orange', species: 'deer', topic: 'season', weapons: ['rifle', 'muzzleloader', 'shotgun'], text: 'Wear blaze orange during gun and muzzleloader seasons. Most states require it, and the amount varies (Tennessee: 500 square inches on head, chest and back). Check your state.' },
  { id: 'g-pressure', species: 'deer', topic: 'season', weapons: ['rifle', 'muzzleloader', 'shotgun'], text: 'Mature bucks go nocturnal fast once guns start. Hunt thick escape cover between bedding and the pressure, and sit all day on opening weekend while other hunters move deer.' },
  { id: 'g-recover', species: 'deer', topic: 'recovery', weapons: ['rifle', 'muzzleloader', 'shotgun'], text: 'After the shot, watch him out of sight, mark where he stood, and wait 30 minutes before trailing. Look for hair and blood at the hit site; a deer that bucks or kicks was usually hit well.' },

  // ---------------------------------------------------------------- muzzleloader
  { id: 'm-one', species: 'deer', topic: 'shot', weapons: ['muzzleloader'], text: 'You get one shot, so make it count. Carry a speed loader with a measured charge and bullet, and reload right after the shot.' },
  { id: 'm-dry', species: 'deer', topic: 'gear', weapons: ['muzzleloader'], text: 'Keep the powder dry: muzzle tape, a primer cover in rain, and leave the gun outside (not in a warm truck) so condensation doesn’t form in the bore.' },
  { id: 'm-range', species: 'deer', topic: 'shot', weapons: ['muzzleloader'], text: 'A scoped inline with a good sabot bullet is accurate to about 150 yards; know your drop. With open sights, keep shots under 100.' },
  { id: 'm-smoke', species: 'deer', topic: 'recovery', weapons: ['muzzleloader'], text: "Smoke hides the hit. Note exactly where he stood and which way he ran before the smoke clears, then wait 30 minutes." },
  { id: 'm-unload', species: 'deer', topic: 'gear', weapons: ['muzzleloader'], text: 'Unload safely at the end of the day (fire into a safe backstop or use a CO2 discharger), and clean the bore after shooting. Residue rusts it fast.' },

  // ---------------------------------------------------------------- shotgun with slugs (deer)
  { id: 's-slugs', species: 'deer', topic: 'gear', weapons: ['shotgun'], text: 'Shotguns are for slugs on deer. A rifled barrel (or rifled choke) with sabot slugs is good to about 100 yards; a smoothbore with Foster-style rifled slugs, keep it under 60–75 yards.' },
  { id: 's-scope', species: 'deer', topic: 'gear', weapons: ['shotgun'], text: 'A low-power scope or red dot on a slug gun makes 75–100 yard shots far more accurate than a bead. Mount it on the receiver or a cantilever barrel.' },
  { id: 's-aim', species: 'deer', topic: 'shot', weapons: ['shotgun'], text: 'Slugs drop fast past 75 yards. Aim behind the front shoulder and know your drop at 100; a slug hits hard, so a good hit usually drops him close.' },
  { id: 's-sight', species: 'deer', topic: 'practice', weapons: ['shotgun'], text: 'Sight in with the exact slug you will hunt. Brands and weights hit in very different places.' },
  { id: 's-cover', species: 'deer', topic: 'setup', weapons: ['shotgun'], text: 'Shotguns shine in thick cover and small woodlots. Set up where shots will be 30–80 yards: funnels, thicket edges and creek crossings.' },

  // ---------------------------------------------------------------- shotgun (turkey)
  { id: 'ts-pattern', species: 'turkey', topic: 'practice', weapons: ['shotgun'], text: 'Pattern your gun with your exact load and choke at 20, 30 and 40 yards on a turkey-head target. You want 10+ pellets in the head and neck at your longest shot.' },
  { id: 'ts-aim', species: 'turkey', topic: 'shot', weapons: ['shotgun'], text: 'Aim at the head and neck where the wattles meet the feathers. A strutting tom tucks his head, so make a sharp cluck or putt; he stretches his neck and that is your shot.' },
  { id: 'ts-range', species: 'turkey', topic: 'shot', weapons: ['shotgun'], text: 'Keep shots under 40 yards (TSS loads stretch it a little; trust your pattern, not the box). Set a decoy at 20 yards as a range marker.' },
  { id: 'ts-gunup', species: 'turkey', topic: 'setup', weapons: ['shotgun'], text: "Sit against a tree wider than your shoulders with your gun up on your knee, pointed where he'll appear. Move the gun only when his head is behind a tree or his fan." },
  { id: 'ts-safety', species: 'turkey', topic: 'setup', weapons: ['shotgun'], text: "Safety: never wear red, white, blue or black (gobbler head and body colors). If another hunter walks in, call out loudly; don't wave or gobble." },
  { id: 'ts-calls', species: 'turkey', topic: 'calling', weapons: ['shotgun'], text: 'With a gun you can call him to 40 yards instead of 10, so you can set up in the open woods and let him come to the call without a decoy.' },
];

export interface BowContext {
  species: Species;
  weapon: Weapon;
  phaseKey: string;
  methods: (DeerMethod | TurkeyMethod)[];
  skill: Skill;
}

/** Archery weapons (compound, recurve, longbow, crossbow). */
export const isBow = (w: Weapon) => isArchery(w);

/** Tips that apply to this hunter now, in topic order. */
export const huntTips = (ctx: BowContext, topics?: BowTopic[]) => bowTips(ctx, topics);

export function bowTips(ctx: BowContext, topics?: BowTopic[]): BowTip[] {
  return BOW_TIPS.filter(
    (t) =>
      t.species === ctx.species &&
      (t.weapons ? t.weapons.includes(ctx.weapon) : isArchery(ctx.weapon)) &&
      (!t.phases || t.phases.includes(ctx.phaseKey)) &&
      (!t.method || ctx.methods.includes(t.method)) &&
      (!t.skills || t.skills.includes(ctx.skill)) &&
      (!topics || topics.includes(t.topic)),
  );
}

/** A short, sit-specific plan: 2–4 lines for a ranked sit, for the hunter's weapon. */
export function sitPlan(opts: {
  species: Species;
  weapon: Weapon;
  methods: (DeerMethod | TurkeyMethod)[];
  phaseKey: string;
  window: 'am' | 'midday' | 'pm';
  standKind: 'stand' | 'blind' | null;
  /** Direction downwind of the stand (where a circling buck ends up) */
  downwind: string | null;
  gunSeason: boolean;
  maxShotYards: number;
}): string[] {
  const out: string[] = [];
  const w = opts.weapon;
  const bow = isArchery(w);
  const hand = w === 'compound' || w === 'recurve' || w === 'longbow';
  const trad = w === 'recurve' || w === 'longbow';
  const yards = opts.species === 'deer' ? opts.maxShotYards : WEAPONS[w].yards.turkey;
  if (opts.species === 'deer') {
    const rut = RUT.includes(opts.phaseKey);
    const pre = opts.phaseKey === 'prerut';
    if (bow && opts.downwind) out.push(`Keep a shooting lane open to the ${opts.downwind}. That's where a buck will circle to scent-check.`);
    if (!bow && w === 'rifle') out.push('Watch the longest sightline you have, and set up a rest (sticks or the rail) before deer show.');
    if (opts.methods.includes('rattle') && (rut || pre) && opts.window !== 'pm')
      out.push(pre ? 'Tickle the antlers lightly (20–30 seconds) once an hour.' : `Rattle every 30–45 minutes (45–90 seconds), with your ${bow ? 'bow' : 'gun'} in hand right after.`);
    else if (opts.methods.includes('grunt') && (rut || pre)) out.push('Blind-call with 2–3 contact grunts or an estrus bleat every 30 minutes.');
    if (opts.methods.includes('decoy') && (rut || pre) && bow) out.push('Decoy 15–20 yards out, crosswind: a buck decoy facing you, or a doe facing away.');
    if (opts.window === 'midday') out.push('All-day sit: pack food and water, and stay still. Rutting bucks cruise midday.');
    if (opts.standKind === 'blind' && hand) out.push('In the blind: sit back in the shadows, open only your shooting windows, and draw slowly.');
    if (w === 'crossbow') out.push('Cock it in the stand, rest it on the rail, and check limb clearance.');
    if (w === 'muzzleloader') out.push('One shot: keep a speed loader handy and reload right after you fire.');
    if (w === 'shotgun') out.push('Slugs: set up where shots will be 30–80 yards, like funnels and thicket edges.');
    if (trad) out.push(`Keep shots under ${yards} yards on a relaxed deer. Draw and shoot in one motion.`);
    else if (bow) out.push(`Range your lanes and keep shots under ${yards} yards: broadside or quartering away only.`);
    else out.push(`Shots under ${yards} yards from a rest, broadside or quartering away, with a safe backstop.`);
    if (opts.gunSeason) out.push(bow ? 'Gun season is open: wear blaze orange even with a bow (many states, including Tennessee, require it), and expect deer to be pushed into thick cover.' : 'Wear blaze orange, and expect pressured deer in thick cover. Sit through midday while other hunters move them.');
  } else {
    if (bow) {
      out.push('Pop-up blind, black clothes, back windows closed.');
      if (opts.methods.includes('decoy')) out.push(`Decoys ${trad ? '5–8' : '5–10'} yards out. Face a jake/strutter decoy toward the blind so he turns his back to you.`);
      out.push(hand ? 'Draw when his fan blocks his view. Aim at the wing butt broadside, or the vent when he faces away.' : 'Rest the crossbow on sticks aimed at the decoy. Wing butt broadside, vent when he faces away.');
    } else {
      out.push(`Sit against a wide tree, gun up on your knee. Head-and-neck shot under ${yards} yards.`);
      if (opts.methods.includes('decoy')) out.push('Decoy at about 20 yards as a range marker.');
    }
    if (opts.window === 'am') out.push('Be set up 30–45 minutes before first light. Soft tree calls, then a fly-down cackle.');
    if (opts.window === 'midday') out.push('Late morning: call every 10–15 minutes. Toms leaving hens are looking for company.');
  }
  return out.slice(0, 4);
}
