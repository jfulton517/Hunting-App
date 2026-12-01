// Land management coach for owners and lease holders who manage a property: what to do this
// month, and over the year, to hold and grow whitetail and wild turkey. Based on widely used
// state agency, extension, National Deer Association and NWTF habitat guidance. Timing shifts
// earlier in the South. Practices that change the land on a lease need the landowner's OK.

export type ManagerRole = 'owner' | 'lease';
export type Habitat = 'hardwoods' | 'pines' | 'thick' | 'fields' | 'crops' | 'plots' | 'water' | 'fescue';

export const HABITAT_LABEL: Record<Habitat, string> = {
  hardwoods: 'Hardwood timber',
  pines: 'Pine timber',
  thick: 'Thick cover / cutover',
  fields: 'Fields or pasture',
  crops: 'Crop fields',
  plots: 'Food plots',
  water: 'Creek or pond',
  fescue: 'Fescue / old field',
};

export type Topic = 'timber' | 'food' | 'predators' | 'harvest' | 'cover' | 'access' | 'fire' | 'monitor' | 'water';
export const TOPIC_LABEL: Record<Topic, string> = {
  timber: 'Timber',
  food: 'Food & plots',
  predators: 'Predators',
  harvest: 'Harvest & herd',
  cover: 'Bedding & nesting cover',
  access: 'Access & sanctuary',
  fire: 'Fire & openings',
  monitor: 'Monitoring',
  water: 'Water',
};

export type SeasonBlock = 'late-winter' | 'spring' | 'summer' | 'early-fall' | 'hunting';
export const BLOCKS: { key: SeasonBlock; name: string; months: number[] }[] = [
  { key: 'late-winter', name: 'Late winter (Jan–Mar)', months: [1, 2, 3] },
  { key: 'spring', name: 'Spring (Apr–May)', months: [4, 5] },
  { key: 'summer', name: 'Summer (Jun–Aug)', months: [6, 7, 8] },
  { key: 'early-fall', name: 'Early fall (Sep–Oct)', months: [9, 10] },
  { key: 'hunting', name: 'Hunting season (Nov–Dec)', months: [11, 12] },
];

export interface MgmtTip {
  id: string;
  title: string;
  body: string;
  species: 'deer' | 'turkey' | 'both';
  topic: Topic;
  /** Months (1–12) when this is the job to do */
  months: number[];
  /** Raise priority when the property has (or lacks) this habitat */
  boostIf?: Habitat[];
  boostIfMissing?: Habitat[];
  /** A key job for its season: ranks ahead of nice-to-haves */
  key?: boolean;
  /** Changes the land itself: on a lease, get the landowner's OK first */
  landChange?: boolean;
  /** Check state law (trapping licenses, burn permits, baiting/mineral rules) */
  legal?: string;
}

export const TIPS: MgmtTip[] = [
  // ---------------------------------------------------------------- turkey
  {
    id: 'nest-predators',
    key: true,
    title: 'Trap nest predators before nesting',
    body: 'Raccoons, opossums and skunks are the main turkey nest raiders. Trapping them hardest from late winter until hens start nesting (about Feb–Apr) gives more nests a chance to hatch. It works best on smaller properties with steady effort, and alongside good nesting cover, not instead of it.',
    species: 'turkey',
    topic: 'predators',
    months: [1, 2, 3, 4],
    legal: 'Furbearer trapping needs a state trapping license and follows trapping seasons. Some states allow nuisance-animal removal outside the season; check your state rules.',
  },
  {
    id: 'hogs',
    title: 'Remove feral hogs year-round',
    body: 'Hogs eat turkey nests and poults, tear up food plots and compete with deer for acorns. Corral traps with a remote gate catch whole sounders; shooting singles only scatters them.',
    species: 'both',
    topic: 'predators',
    months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    legal: 'Hog rules (night shooting, transport, trapping) vary by state.',
  },
  {
    id: 'no-mow',
    key: true,
    title: 'Don’t mow fields during nesting and brood season',
    body: 'Hens nest in 1–3 ft tall grass and weeds from April into June, and poults use the same fields through July. Leave field edges, roadsides and openings unmown until mid-July or later.',
    species: 'turkey',
    topic: 'cover',
    months: [4, 5, 6, 7],
    boostIf: ['fields', 'fescue'],
  },
  {
    id: 'brood-fields',
    title: 'Create bug-rich brood fields',
    body: 'Poults live on insects for their first weeks and need weedy, open ground they can walk through with cover overhead: ragweed, partridge pea, clover and native forbs. Light disking of strips in fall or winter brings back these annual weeds the next summer.',
    species: 'turkey',
    topic: 'cover',
    months: [10, 11, 12, 1, 2],
    boostIf: ['fields', 'fescue'],
    landChange: true,
  },
  {
    id: 'roost-trees',
    title: 'Protect roost timber',
    body: 'Turkeys roost in tall, mature pines or big hardwoods, often along creek bottoms and ridges sheltered from the wind. Keep those stands when cutting timber, and don’t build access roads or hunt right under them.',
    species: 'turkey',
    topic: 'timber',
    months: [1, 2, 3, 9, 10, 11, 12],
    boostIf: ['hardwoods', 'pines', 'water'],
  },
  {
    id: 'strut-zones',
    title: 'Keep open strut zones',
    body: 'Gobblers strut where hens can see them: short-grass fields, wide logging roads, burned woods and food-plot edges. Mow or burn a few openings and “daylight” woods roads (cut back the edges) so there’s open ground near roosts.',
    species: 'turkey',
    topic: 'fire',
    months: [1, 2, 3, 8, 9],
    landChange: true,
  },
  {
    id: 'turkey-timber',
    title: 'Best timber for turkeys: open, mature and burned',
    body: 'Turkeys do best with mature, mast-producing hardwoods (oaks, beech, hickory) mixed with thinned pine stands that are burned every 2–3 years. That combination gives acorns in fall and winter, an open understory to see predators, and green, bug-rich ground cover for nesting and broods.',
    species: 'turkey',
    topic: 'timber',
    months: [1, 2, 3, 10, 11, 12],
    boostIf: ['pines', 'hardwoods'],
    landChange: true,
  },
  {
    id: 'turkey-season-pressure',
    key: true,
    title: 'Go easy on gobblers during the season',
    body: 'Limit how many hunters and days hit the same birds, stay away from roosts, and avoid calling the same tom day after day. Pressured birds gobble less and leave. Taking only adult gobblers leaves jakes to become next year’s longbeards.',
    species: 'turkey',
    topic: 'harvest',
    months: [3, 4, 5],
  },
  {
    id: 'brood-counts',
    title: 'Count poults and report brood sightings',
    body: 'From June to August, note every hen and how many poults she has. Several poults per hen means a good hatch. Many states run summer brood surveys and want your sightings.',
    species: 'turkey',
    topic: 'monitor',
    months: [6, 7, 8],
  },
  // ---------------------------------------------------------------- deer
  {
    id: 'deer-timber',
    title: 'Best timber for whitetails: young, thick and varied',
    body: 'Deer bed and browse in young, thick regrowth. A clearcut or heavy thinning is prime cover for about 3–10 years, then it shades out. Mature oaks give acorns in fall. The best deer properties have a patchwork of ages: some mature mast timber, some thinned stands and some young cutovers.',
    species: 'deer',
    topic: 'timber',
    months: [1, 2, 3, 12],
    boostIf: ['hardwoods', 'pines'],
    boostIfMissing: ['thick'],
    landChange: true,
  },
  {
    id: 'tsi',
    title: 'Release your best mast trees (TSI)',
    body: 'Timber stand improvement: pick healthy white and red oaks with big, full crowns, and kill or cut the trees crowding them. Freed-up oaks grow faster and drop more acorns. White oaks bear most years, red oaks every other year, so keep both. Soft-mast trees (persimmon, crabapple, wild plum) are worth releasing too.',
    species: 'both',
    topic: 'timber',
    months: [1, 2, 3, 7, 8],
    boostIf: ['hardwoods'],
    landChange: true,
  },
  {
    id: 'hinge-cut',
    title: 'Make bedding cover where it’s thin',
    body: 'If deer leave your property to bed, create cover: hinge-cut low-value trees (cut partway so they fall but stay alive), cut a small clearing to let sun in, or plant thick conifers. Put bedding areas where you can hunt them with the prevailing wind and still get in and out unseen.',
    species: 'deer',
    topic: 'cover',
    months: [1, 2, 3],
    boostIfMissing: ['thick'],
    landChange: true,
  },
  {
    id: 'nwsg',
    title: 'Swap fescue for native grasses',
    body: 'Tall fescue is poor food and poor cover for both deer and turkeys. Kill it and let native warm-season grasses and wildflowers take over (switchgrass, big bluestem, Indiangrass, partridge pea). They give fawns hiding cover, deer bedding, and ideal turkey nesting and brood habitat.',
    species: 'both',
    topic: 'cover',
    months: [3, 4, 9, 10],
    boostIf: ['fescue', 'fields'],
    landChange: true,
  },
  {
    id: 'edge-feather',
    title: 'Feather hard field edges',
    body: 'Cut or hinge the trees along the first 30–50 ft of woods next to a field. The sun brings in browse and briars, giving a soft edge that deer feed and travel along in daylight and that hens nest in.',
    species: 'both',
    topic: 'cover',
    months: [1, 2, 3],
    boostIf: ['fields', 'crops', 'plots'],
    landChange: true,
  },
  {
    id: 'cool-plots',
    key: true,
    title: 'Plant cool-season food plots',
    body: 'Cereal grains (wheat, oats, cereal rye), clovers and brassicas draw deer from early season through late winter, and turkeys use clover and grain plots in spring. Soil test and lime to a pH of 6–7 first; it often matters more than seed. Small, hidden “kill plots” near bedding are easier to hunt than big plots.',
    species: 'both',
    topic: 'food',
    months: [8, 9, 10],
    boostIf: ['plots', 'fields'],
    landChange: true,
  },
  {
    id: 'warm-plots',
    title: 'Plant warm-season forage',
    body: 'Soybeans, cowpeas, lablab and other summer legumes give deer the protein they need in summer for antler growth and milk for fawns. Plant big enough plots, or protect them, so deer don’t wipe them out before they grow.',
    species: 'deer',
    topic: 'food',
    months: [4, 5, 6],
    boostIf: ['plots', 'fields'],
    landChange: true,
  },
  {
    id: 'standing-crops',
    title: 'Leave some crops standing',
    body: 'If the property is farmed, ask to leave a few rows or a corner of corn or soybeans standing into winter. Late-season standing food is a deer magnet after the rut and gives turkeys winter food.',
    species: 'both',
    topic: 'food',
    months: [8, 9, 10, 11],
    boostIf: ['crops'],
  },
  {
    id: 'sanctuary',
    key: true,
    title: 'Set aside a no-entry sanctuary',
    body: 'Keep 10–20% of the property, ideally the thickest bedding cover, as a sanctuary nobody walks into all season, even to track a deer unless it’s needed. Mature bucks stay on properties where they feel safe in daylight.',
    species: 'deer',
    topic: 'access',
    months: [7, 8, 9, 10, 11, 12],
  },
  {
    id: 'access-routes',
    title: 'Plan stand access routes',
    body: 'Lay out entry and exit routes that keep your scent and sight away from bedding and feeding areas: use creeks, ditches, the back sides of ridges and screening cover (plant tall grass or switchgrass along field edges). A stand you can’t reach unseen gets burned fast.',
    species: 'deer',
    topic: 'access',
    months: [1, 2, 3, 6, 7],
  },
  {
    id: 'summer-stands',
    key: true,
    title: 'Hang stands and trim lanes in summer',
    body: 'Do the noisy work (hanging stands, cutting shooting lanes, clearing trails) by early August, so the woods settle before season. Going in during September leaves fresh scent and disturbance right before the best early-season sits.',
    species: 'deer',
    topic: 'access',
    months: [6, 7, 8],
  },
  {
    id: 'camera-survey',
    key: true,
    title: 'Run a late-summer camera survey',
    body: 'Use one camera per 80–100 acres for about two weeks in August or early September, on trails, scrapes or (where legal) minerals or bait. Count bucks, does and fawns to estimate the buck-to-doe ratio and how many fawns made it, then set your harvest goals from that.',
    species: 'deer',
    topic: 'monitor',
    months: [8, 9],
    legal: 'Baiting and minerals are banned in many states and in CWD management zones. Check your state rules.',
  },
  {
    id: 'doe-harvest',
    title: 'Set doe harvest goals from your data',
    body: 'Balance the herd with what the land can feed. Signs of too many deer: a heavy browse line, few fawns per doe and light yearling weights. Taking does early in the season, when it fits your plan, also keeps pressure low around the rut.',
    species: 'deer',
    topic: 'harvest',
    months: [9, 10, 11, 12],
  },
  {
    id: 'pass-young',
    key: true,
    title: 'Pass young bucks',
    body: 'Let 1.5- and 2.5-year-old bucks walk. Most of a buck’s antler growth comes at 3.5 and older. Agree on a minimum age with everyone who hunts the property, and judge age by body (see the Bucks tab), not antlers alone.',
    species: 'deer',
    topic: 'harvest',
    months: [10, 11, 12],
  },
  {
    id: 'harvest-records',
    title: 'Keep harvest and observation records',
    body: 'For every deer taken, record the date, sex, weight, jawbone age and whether a doe was nursing. Log every sit (this app’s hunt log does it). Deer seen per hour across seasons is one of the best signs of whether your management is working.',
    species: 'both',
    topic: 'monitor',
    months: [10, 11, 12, 1],
  },
  {
    id: 'pressure',
    title: 'Rotate stands and limit pressure',
    body: 'Hunt each stand only on its right wind, and rest it a few days after a sit. Fewer, better-timed sits beat hunting every day. Use the Sits tab to save your best stands for your best days.',
    species: 'deer',
    topic: 'access',
    months: [10, 11, 12],
  },
  {
    id: 'coyotes-fawns',
    title: 'Consider coyote control before fawning',
    body: 'Where fawn numbers are low, trapping coyotes in late winter and spring, before and during fawning (about May–June), can lift fawn survival. Good fawning cover (thick old fields, native grasses) is the long-term fix.',
    species: 'deer',
    topic: 'predators',
    months: [2, 3, 4, 5],
    legal: 'Trapping needs a state license and follows trapping seasons; check your state rules.',
  },
  {
    id: 'fire',
    title: 'Use prescribed fire',
    body: 'Burning pine stands and fields every 2–3 years clears out the understory and brings back tender browse, wildflowers and insects. Deer and turkeys flock to fresh burns. Burn units in rotation so there’s always unburned cover somewhere.',
    species: 'both',
    topic: 'fire',
    months: [1, 2, 3],
    boostIf: ['pines', 'fields', 'fescue'],
    landChange: true,
    legal: 'Most states need a burn permit, and many recommend or require a certified burn manager. Contact your state forestry agency.',
  },
  {
    id: 'water',
    title: 'Add water near bedding',
    body: 'On dry ground, a small water hole (a buried tub or a scraped low spot) near bedding cover gives deer a reason to move in daylight, especially early season and during the rut.',
    species: 'deer',
    topic: 'water',
    months: [6, 7, 8],
    boostIfMissing: ['water'],
    landChange: true,
  },
  {
    id: 'post-season-scout',
    key: true,
    title: 'Scout right after the season',
    body: 'Late winter is the best time to scout: sign from the rut is still fresh and you can’t spook deer you won’t hunt for months. Walk the property, mark rubs, scrapes, beds and trails on the map, and look for shed antlers to see which bucks survived.',
    species: 'deer',
    topic: 'monitor',
    months: [1, 2, 3],
  },
  {
    id: 'turkey-roost-scout',
    title: 'Roost birds and map their routine',
    body: 'In late winter and early spring, listen at dawn and dusk, mark roosts and gobbles on the map (the app finds where gobble lines cross), and note where birds go after fly-down. That tells you where to hunt and which timber and openings to protect.',
    species: 'turkey',
    topic: 'monitor',
    months: [2, 3],
  },
];

export interface LandProfile {
  role: ManagerRole;
  acres: number | null;
  habitat: Habitat[];
}

export interface RankedTip extends MgmtTip {
  score: number;
  leaseNote: string | null;
}

/** Shift month windows a few weeks earlier in the South (planting and burning start sooner). */
function monthsFor(t: MgmtTip, lat: number): number[] {
  if (lat >= 36 || t.months.length >= 12) return t.months;
  const early = new Set(t.months);
  for (const m of t.months) early.add(m === 1 ? 12 : m - 1);
  return [...early];
}

export function tipsFor(profile: LandProfile, species: 'deer' | 'turkey', month: number, lat: number): RankedTip[] {
  const has = new Set(profile.habitat);
  return TIPS.filter((t) => t.species === species || t.species === 'both')
    .map((t) => {
      const ms = monthsFor(t, lat);
      let score = ms.includes(month) ? 10 : 0;
      if (t.species === species) score += 2;
      if (t.key) score += 6;
      if (t.boostIf?.some((h) => has.has(h))) score += 3;
      if (t.boostIfMissing?.some((h) => !has.has(h))) score += 2;
      if (profile.role === 'lease' && t.landChange) score -= 1;
      return {
        ...t,
        months: ms,
        score,
        leaseNote: profile.role === 'lease' && t.landChange ? 'On a lease: this changes the land, so get the landowner’s OK in writing first.' : null,
      };
    })
    .sort((a, b) => b.score - a.score);
}

/** The few jobs that matter most this month. */
export function thisMonth(profile: LandProfile, species: 'deer' | 'turkey', month: number, lat: number, n = 4): RankedTip[] {
  return tipsFor(profile, species, month, lat)
    .filter((t) => t.months.includes(month))
    .slice(0, n);
}

/** The year laid out by season block, so owners can plan ahead. */
export function yearPlan(profile: LandProfile, species: 'deer' | 'turkey', lat: number): { block: (typeof BLOCKS)[number]; tips: RankedTip[] }[] {
  const all = tipsFor(profile, species, 0, lat);
  return BLOCKS.map((block) => ({
    block,
    tips: all.filter((t) => t.months.length < 12 && t.months.some((m) => block.months.includes(m))).sort((a, b) => b.score - a.score),
  }));
}

/** Rule-of-thumb numbers for this property's size. */
export function sizeGuide(acres: number | null, species: 'deer' | 'turkey'): string[] {
  if (!acres || acres <= 0) return [];
  const r = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10);
  const out = [
    species === 'deer'
      ? `Sanctuary: about ${r(acres * 0.1)}–${r(acres * 0.2)} acres of thick cover left alone all season.`
      : `Nesting and brood cover: aim for at least ${r(acres * 0.1)}–${r(acres * 0.2)} acres of unmown native grass, weeds and burned woods.`,
    `Food plots and openings: a common target is 1–5% of the property, about ${r(acres * 0.01)}–${r(acres * 0.05)} acres.`,
  ];
  if (species === 'deer') out.push(`Late-summer camera survey: about ${Math.max(1, Math.round(acres / 90))} camera${Math.round(acres / 90) > 1 ? 's' : ''} for two weeks.`);
  if (acres < 150)
    out.push(
      species === 'deer'
        ? 'On a smaller property, team up with neighbors on buck age goals and doe harvest. Deer range over more than your acres.'
        : 'On a smaller property, work with neighbors: a flock’s spring range often covers several farms.',
    );
  return out;
}

/** What the app's own data says about this property. */
export function dataNotes(o: { species: 'deer' | 'turkey'; seenPerHour: number | null; sits: number; roostsMarked: number; standsWithoutLocation: number; camerasCount: number }): string[] {
  const out: string[] = [];
  if (o.species === 'deer' && o.sits >= 5 && o.seenPerHour != null && o.seenPerHour < 0.5)
    out.push(`Your logged sits average ${o.seenPerHour.toFixed(1)} deer an hour. Low numbers usually point to thin cover or food; start with bedding cover and food plots.`);
  if (o.species === 'turkey' && o.roostsMarked === 0) out.push('No roosts marked yet. Roosting birds this spring tells you which timber to protect and where to put strut openings.');
  if (o.species === 'deer' && o.camerasCount === 0) out.push('No trail cameras added yet. A late-summer survey is the easiest way to see what your management is doing.');
  if (o.standsWithoutLocation > 0) out.push(`${o.standsWithoutLocation} stand${o.standsWithoutLocation === 1 ? ' has' : 's have'} no map location. Placing them helps plan access routes and a sanctuary.`);
  return out;
}
