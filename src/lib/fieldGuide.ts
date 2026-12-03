// Field guide for scouting: quick "answer a question or two" keys for things that are hard to name
// in the woods (which oak, which tree, fresh or old sign, gobbler or hen), and how-to-tell notes
// for each find. Plain text and drawings only, so it all works with no signal.
import type { MarkKind } from './data/types';
import type { ScoutGroup, Species } from './scouting';

/** Drawings in FieldGuide.tsx */
export type Pic =
  | 'leaf_white_oak'
  | 'leaf_red_oak'
  | 'leaf_chestnut_oak'
  | 'leaf_willow_oak'
  | 'acorn_white'
  | 'acorn_red'
  | 'leaf_hickory'
  | 'leaf_poplar'
  | 'leaf_beech'
  | 'leaf_sweetgum'
  | 'pine_bundle'
  | 'bark_persimmon'
  | 'track_deer'
  | 'track_turkey'
  | 'drop_j'
  | 'drop_round'
  | 'drop_deer';

export interface KeyResult {
  /** What it is */
  name: string;
  /** What it means for hunting */
  why: string;
  /** Log it as this (with this detail) */
  kind?: MarkKind;
  detail?: string;
}
export interface KeyOption {
  label: string;
  hint?: string;
  pic?: Pic;
  next: string | KeyResult;
}
export interface KeyStep {
  q: string;
  tip?: string;
  options: KeyOption[];
}
export interface FieldKey {
  id: string;
  title: string;
  species: Species[];
  group: ScoutGroup;
  start: string;
  steps: Record<string, KeyStep>;
}

export const FIELD_KEYS: FieldKey[] = [
  {
    id: 'oak',
    title: 'White oak or red oak?',
    species: ['deer', 'turkey'],
    group: 'food',
    start: 'leaf',
    steps: {
      leaf: {
        q: 'Look at a leaf on the tree or right under it. What are the tips like?',
        tip: 'No leaves? Use the acorns instead.',
        options: [
          { label: 'Rounded lobes, no points', pic: 'leaf_white_oak', next: { name: 'White oak group', why: 'Sweet acorns deer and turkeys eat first. When white oaks drop, deer feed under them before almost anything else.', kind: 'acorns_white' } },
          { label: 'Pointed lobes with tiny bristle tips', pic: 'leaf_red_oak', next: { name: 'Red oak group', why: 'Bitter acorns: deer eat them once the white oaks are gone, often late season. They last into winter.', kind: 'acorns_red' } },
          { label: 'Long leaf with wavy, rounded teeth (no deep lobes)', pic: 'leaf_chestnut_oak', next: { name: 'Chestnut oak (white oak group)', why: 'Big acorns on dry ridges. Counts as white oak: deer hit them hard when they drop.', kind: 'acorns_white' } },
          { label: 'Long, narrow leaf like a willow, or small paddle-shaped leaf', pic: 'leaf_willow_oak', next: { name: 'Willow or water oak (red oak group)', why: 'Small acorns deer love, usually in bottoms. Counts as red oak.', kind: 'acorns_red' } },
          { label: 'No leaves to look at', next: 'acorn' },
        ],
      },
      acorn: {
        q: 'Look at the acorn. Peel the shell and look inside, or look at the cap.',
        options: [
          { label: 'Inside of shell is smooth; cap has warty, knobby scales', pic: 'acorn_white', next: { name: 'White oak group', why: 'Sweet acorns deer and turkeys eat first.', kind: 'acorns_white' } },
          { label: 'Inside of shell is fuzzy or woolly; cap scales are flat and tight', pic: 'acorn_red', next: { name: 'Red oak group', why: 'Bitter acorns deer eat later in the season.', kind: 'acorns_red' } },
          { label: 'Can’t tell: check the bark', next: 'bark' },
        ],
      },
      bark: {
        q: 'Look at the bark on the trunk.',
        options: [
          { label: 'Light gray, flaky or scaly plates you could peel', next: { name: 'Probably white oak', why: 'Sweet acorns, eaten first.', kind: 'acorns_white' } },
          { label: 'Darker, with long flat shiny stripes ("ski tracks") down the ridges', next: { name: 'Probably red oak', why: 'Bitter acorns, eaten later.', kind: 'acorns_red' } },
          { label: 'Deep, thick ridges like a mountain range', next: { name: 'Probably chestnut oak (white oak group)', why: 'Big acorns on dry ridges.', kind: 'acorns_white' } },
        ],
      },
    },
  },
  {
    id: 'drop',
    title: 'Are acorns dropping now?',
    species: ['deer', 'turkey'],
    group: 'food',
    start: 'ground',
    steps: {
      ground: {
        q: 'Look on the ground under the tree.',
        options: [
          { label: 'Fresh green or brown acorns, chewed caps and bits of shell', next: { name: 'Dropping now', why: 'This is a hot food source right now. Hunt the trails coming to it.', detail: 'Dropping now' } },
          { label: 'Lots of acorns on the tree, few on the ground', next: { name: 'Heavy crop, not dropping yet', why: 'Will be a hot spot in a week or two. Check back.', detail: 'Heavy crop' } },
          { label: 'Only a few acorns anywhere', next: { name: 'Light crop', why: 'Worth noting, but deer will look elsewhere.', detail: 'Light crop' } },
        ],
      },
    },
  },
  {
    id: 'tree',
    title: 'What tree is this?',
    species: ['deer', 'turkey'],
    group: 'cover',
    start: 'type',
    steps: {
      type: {
        q: 'Needles or broad leaves?',
        options: [
          { label: 'Needles in little bundles, cones', pic: 'pine_bundle', next: { name: 'Pine', why: 'Thick young pines are bedding cover for deer. Tall pines are favorite turkey roosts.', kind: 'pines' } },
          { label: 'Broad leaves', next: 'leaf' },
        ],
      },
      leaf: {
        q: 'What do the leaves look like?',
        options: [
          { label: 'Lobed leaves (wavy edges cut deep), acorns', pic: 'leaf_white_oak', next: 'oak' },
          { label: 'Several leaflets on one stem (5–7), nuts in a thick husk', pic: 'leaf_hickory', next: { name: 'Hickory', why: 'Squirrels love the nuts; deer eat few. Part of good mature hardwoods.', kind: 'hardwoods' } },
          { label: 'Square tulip-shaped leaf, tall straight trunk', pic: 'leaf_poplar', next: { name: 'Yellow (tulip) poplar', why: 'Little food for deer or turkey. Big poplar stands are open timber with little to hold game.', kind: 'hardwoods' } },
          { label: 'Oval toothed leaf with straight veins, smooth gray bark', pic: 'leaf_beech', next: { name: 'Beech', why: 'Beechnuts are eaten by deer and turkeys. Dead leaves stay on young beech in winter, making cover.', kind: 'hardwoods' } },
          { label: 'Star-shaped leaf, spiky gum balls', pic: 'leaf_sweetgum', next: { name: 'Sweetgum', why: 'No food value. Young sweetgum thickets can be bedding cover.', kind: 'thicket' } },
          { label: 'Blocky bark like alligator skin, orange fruit in fall', pic: 'bark_persimmon', next: { name: 'Persimmon', why: 'Deer candy when the fruit drops, Sept–Nov. A great early-season stand tree.', kind: 'soft_mast' } },
        ],
      },
      oak: {
        q: 'It’s an oak. Rounded lobe tips or pointed with bristles?',
        options: [
          { label: 'Rounded', pic: 'leaf_white_oak', next: { name: 'White oak', why: 'Top fall food for deer and turkeys.', kind: 'acorns_white' } },
          { label: 'Pointed, bristle-tipped', pic: 'leaf_red_oak', next: { name: 'Red oak', why: 'Late-season acorns.', kind: 'acorns_red' } },
        ],
      },
    },
  },
  {
    id: 'cover',
    title: 'What kind of cover is this?',
    species: ['deer', 'turkey'],
    group: 'cover',
    start: 'see',
    steps: {
      see: {
        q: 'Stand still and look around. How far can you see?',
        options: [
          { label: 'Less than 30 yards: thick brush, vines, young trees', next: 'thick' },
          { label: 'Far: big trees, open underneath', next: { name: 'Mature, open timber', why: 'Travel and feeding area (acorns), not bedding. Turkeys like open hardwoods to roost and walk.', kind: 'hardwoods' } },
          { label: 'Open field next to woods', next: { name: 'Field edge', why: 'Deer enter fields here at dusk; turkeys strut here in the spring.', kind: 'field_edge' } },
          { label: 'Knee-high grass and weeds with some brush', next: { name: 'Nesting cover', why: 'Where hens nest in spring. Gobblers stay close by.', kind: 'nesting_cover' } },
        ],
      },
      thick: {
        q: 'Are there old stumps, logging roads or slash piles?',
        options: [
          { label: 'Yes: it was logged a few years ago', next: { name: 'Cutover / clearcut', why: 'Prime bedding and browse 2–10 years after logging. Hunt the edges, don’t walk through it.', kind: 'cutover' } },
          { label: 'No: thick brush, vines or young pines', next: { name: 'Thick cover', why: 'Likely bedding. Older bucks bed in the thickest spots, often on points with the wind at their back.', kind: 'thicket' } },
        ],
      },
    },
  },
  {
    id: 'rubscrape',
    title: 'Rub or scrape? Fresh or old?',
    species: ['deer'],
    group: 'sign',
    start: 'what',
    steps: {
      what: {
        q: 'What did you find?',
        options: [
          { label: 'Bark scraped off a small tree, 1–4 feet up', next: 'rub' },
          { label: 'A bare patch of pawed dirt under a low branch', next: 'scrape' },
        ],
      },
      rub: {
        q: 'Look at the scraped wood and the tree.',
        options: [
          { label: 'Tree thicker than your wrist, or several rubs in a line', next: { name: 'Big rub / rub line', why: 'Big trees are mostly rubbed by mature bucks. A line of rubs shows the way he travels.', kind: 'rub', detail: 'Big tree' } },
          { label: 'Light, wet wood with fresh shavings on the ground', next: { name: 'Fresh rub', why: 'Made in the last few days: a buck is using this area now.', kind: 'rub' } },
          { label: 'Gray, dry wood; edges healing', next: { name: 'Old rub', why: 'From earlier in the season or last year. Still shows a travel route.', kind: 'rub' } },
        ],
      },
      scrape: {
        q: 'Look at the dirt and the branch above it.',
        options: [
          { label: 'Dark, loose dirt, no leaves in it, may smell musky', next: { name: 'Fresh, active scrape', why: 'Bucks are checking it now. Great stand spot downwind of it.', kind: 'scrape', detail: 'Fresh / active' } },
          { label: 'Branch above is broken or chewed', next: { name: 'Scrape with a licking branch', why: 'Bucks leave scent on the branch. These get used year after year.', kind: 'scrape', detail: 'Licking branch' } },
          { label: 'Leaves blown into it, dirt hard', next: { name: 'Old scrape', why: 'Not being worked right now.', kind: 'scrape', detail: 'Old' } },
        ],
      },
    },
  },
  {
    id: 'tracks',
    title: 'Whose tracks or droppings?',
    species: ['deer', 'turkey'],
    group: 'sign',
    start: 'what',
    steps: {
      what: {
        q: 'What do you see?',
        options: [
          { label: 'Two-toed, heart-shaped track', pic: 'track_deer', next: { name: 'Deer tracks', why: 'Over 2½ inches long is usually a big deer. Lots of tracks show a regular trail.', kind: 'tracks' } },
          { label: 'Three long toes forward, like a big chicken', pic: 'track_turkey', next: 'turkeytrack' },
          { label: 'Small dark oval pellets in a pile', pic: 'drop_deer', next: { name: 'Deer droppings', why: 'Shiny and moist means fresh (hours to a day or two). Piles show where deer spend time.', kind: 'droppings' } },
          { label: 'Droppings shaped like a J or straight line', pic: 'drop_j', next: { name: 'Gobbler droppings', why: 'Gobblers leave J-shaped droppings. A sure sign a tom is using this spot.', kind: 'turkey_droppings', detail: 'J-shaped (gobbler)' } },
          { label: 'Round, spiral or blob droppings with white tips', pic: 'drop_round', next: { name: 'Hen droppings', why: 'Hens are here; gobblers follow the hens in spring.', kind: 'turkey_droppings', detail: 'Round (hen)' } },
        ],
      },
      turkeytrack: {
        q: 'Measure the middle toe (a dollar bill is 6 in long).',
        options: [
          { label: 'Track longer than 4½ in, middle toe over 2½ in', next: { name: 'Gobbler tracks', why: 'Big tracks are usually a gobbler.', kind: 'turkey_tracks', detail: 'Big (gobbler)' } },
          { label: 'Smaller', next: { name: 'Hen or young bird tracks', why: 'Birds are using the area.', kind: 'turkey_tracks', detail: 'Small' } },
        ],
      },
    },
  },
  {
    id: 'turkeysign',
    title: 'What turkey sign is this?',
    species: ['turkey'],
    group: 'sign',
    start: 'what',
    steps: {
      what: {
        q: 'What do you see?',
        options: [
          { label: 'Leaves raked into V-shaped patches, bare dirt showing', next: { name: 'Scratchings', why: 'Birds feeding through the woods. Fresh scratchings have moist dirt and unbroken leaves.', kind: 'scratching' } },
          { label: 'A shallow bowl of loose, fine dirt, feathers nearby', next: { name: 'Dusting area', why: 'Turkeys bathe here midday, often on field edges and logging roads. Great midday spot.', kind: 'dust' } },
          { label: 'Thin straight lines in the dirt beside tracks', next: { name: 'Strut zone (wing drag)', why: 'A gobbler strutted and dragged his wing tips. He comes here to show off for hens.', kind: 'strut', detail: 'Wing drag marks' } },
          { label: 'Droppings and feathers piled under big trees', next: { name: 'Roost', why: 'Birds sleep in these trees. Set up 100–150 yards away, never under it.', kind: 'roost' } },
          { label: 'A long black feather with a curved tip or a beard hair', next: { name: 'Gobbler feather', why: 'Breast feathers with black tips are a gobbler; buff tips are a hen.', kind: 'feathers' } },
        ],
      },
    },
  },
  {
    id: 'browse',
    title: 'What are deer eating here?',
    species: ['deer'],
    group: 'food',
    start: 'what',
    steps: {
      what: {
        q: 'What are you looking at?',
        options: [
          { label: 'Twig tips torn off, ragged and frayed', next: { name: 'Deer browse', why: 'Deer have no top front teeth, so they tear twigs (rabbits cut them clean at an angle). Heavy browse means deer feed here.', kind: 'browse' } },
          { label: 'Thorny green vine with heart-shaped leaves', next: { name: 'Greenbrier', why: 'A top deer browse all winter. Thick patches are bedding and food in one.', kind: 'browse' } },
          { label: 'Fruit on the ground: persimmon, apple, pear, grapes', next: { name: 'Soft mast', why: 'Deer and turkeys go out of their way for falling fruit. Great early-season spot.', kind: 'soft_mast' } },
          { label: 'Field of clover, wheat, oats or brassicas', next: { name: 'Food plot / green field', why: 'Evening feeding spot for deer and strut zone for turkeys.', kind: 'food_plot' } },
          { label: 'Corn or soybeans', next: { name: 'Crop field', why: 'Deer feed here at dusk; hunt the trails coming in.', kind: 'ag_field' } },
        ],
      },
    },
  },
  {
    id: 'terrain',
    title: 'Saddle, bench or ridge point?',
    species: ['deer', 'turkey'],
    group: 'terrain',
    start: 'what',
    steps: {
      what: {
        q: 'Look at the lay of the land around you.',
        options: [
          { label: 'A low dip between two higher hills on a ridge', next: { name: 'Saddle', why: 'Deer cross ridges through saddles. One of the best stand spots in hill country.', kind: 'saddle' } },
          { label: 'A flat shelf part way up a steep hillside', next: { name: 'Bench', why: 'Deer walk benches along the hill instead of climbing. Bucks often bed on the edge.', kind: 'bench' } },
          { label: 'The end of a ridge that drops off on three sides', next: { name: 'Ridge point', why: 'Bucks bed on points to watch below with the wind at their back.', kind: 'ridge_point' } },
          { label: 'A narrow strip of cover between fields, water or cliffs', next: { name: 'Pinch point / funnel', why: 'Deer are squeezed through here. Great stand spot.', kind: 'crossing' } },
        ],
      },
    },
  },
];

export const keysFor = (species: Species, group?: ScoutGroup) => FIELD_KEYS.filter((k) => k.species.includes(species) && (!group || k.group === group));
