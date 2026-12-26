// The Learn hub: a built-in, offline library that teaches the "why" behind deer and turkey
// behavior, reading sign, judging and scoring animals, and how the Huntability score works. Pure
// data (no Leaflet, no I/O) so it ships in the app and is easy to test and extend.
//
// Content is written to match the biology the scoring model is built on (see docs/research.md).
// Keep lessons concise and accurate; cite the general source of a claim in the text, not a URL.

export type LearnCategory = 'deer' | 'turkey' | 'score';

export interface LessonSection {
  heading?: string;
  paras?: string[];
  bullets?: string[];
}

export interface Lesson {
  id: string;
  title: string;
  /** One-line teaser shown before the lesson is opened. */
  teaser: string;
  sections: LessonSection[];
}

export interface LearnTopic {
  id: string;
  category: LearnCategory;
  title: string;
  icon: string;
  summary: string;
  lessons: Lesson[];
}

export const LEARN_TOPICS: LearnTopic[] = [
  // ------------------------------------------------------------------ deer
  {
    id: 'buck-behavior',
    category: 'deer',
    title: 'How a mature buck thinks',
    icon: '🦌',
    summary: 'Why old bucks act nothing like the deer you see at 2 years old.',
    lessons: [
      {
        id: 'why-nocturnal',
        title: 'Why mature bucks go nocturnal',
        teaser: 'Old bucks survive by moving in the dark — here is what flips them back to daylight.',
        sections: [
          {
            paras: [
              'A buck that reaches 4+ years old has survived several seasons of hunting pressure, and he does it by being cautious and by moving most at night. GPS-collar studies consistently show mature bucks make most of their daylight moves short, close to cover, and on their terms.',
              'That does not mean he never moves in daylight. It means the window is narrow, and a few specific triggers are what open it.',
            ],
          },
          {
            heading: 'What gets him up in daylight',
            bullets: [
              'A sharp drop in temperature — a passing cold front is the single most reliable trigger.',
              'The rut: during the seeking and chasing phases, the drive to find does overrides caution and bucks move all day.',
              'Low pressure from hunters: a spot he feels safe in, hunted rarely and entered without educating him.',
              'Cold, short days late in the season, when he has to feed in daylight to keep weight on.',
            ],
          },
          {
            heading: 'What this means for you',
            paras: [
              'Hunt the triggers, not the calendar. A random warm day in the lull is a low-odds sit; a cold front during the rut is the morning you take off work. The Huntability score weights exactly these things.',
            ],
          },
        ],
      },
      {
        id: 'core-area',
        title: 'Home range, core area, and bedding',
        teaser: 'A buck lives in a few hundred acres, but hunts out of a few dozen.',
        sections: [
          {
            paras: [
              "A mature buck's home range is often a square mile or so, but he spends most of his time in a much smaller core area — frequently 10–50 acres of the thickest, most secure cover he can find. He beds where he can use wind and thermals to smell danger and use terrain to see it.",
              'Bucks bed on the downwind edge of cover, often on a point or bench, so a rising or falling thermal brings them scent from the direction their eyes cannot cover. Beat that, and you beat the buck.',
            ],
          },
          {
            heading: 'Hunt the edges, not the bedroom',
            bullets: [
              'Set up between bedding and food, on the trail he uses, not in the bedding itself.',
              'Mornings: catch him returning to bed (closer to cover). Evenings: catch him leaving for food.',
              'One wrong-wind sit in his core area can push him out for weeks. Protect your best spots.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'the-rut',
    category: 'deer',
    title: 'The rut, phase by phase',
    icon: '📅',
    summary: 'What bucks are doing from the pre-rut through the second rut — and how to hunt each.',
    lessons: [
      {
        id: 'rut-phases',
        title: 'The five phases of the rut',
        teaser: 'The best week of the year is short. Know which phase you are in.',
        sections: [
          {
            bullets: [
              'Pre-rut: bucks make rubs and scrapes and start to cruise. Hunt scrape lines, rub lines, and transition areas; mornings improve by the day.',
              'Seeking & chasing: the best daylight movement of the year. Bucks are on their feet all day looking for the first does. Sit all day near doe bedding and funnels.',
              'Peak breeding (lockdown): once bucks are paired with estrous does, movement turns erratic and they often go quiet, tucked in cover with a doe. Hunt doe areas and be patient.',
              'Post-rut: breeding winds down and worn-out bucks return to food to recover. Afternoons over the best feed are best.',
              'Second rut: roughly a month after the peak, unbred and yearling does cycle, sparking a short second wave of chasing.',
            ],
          },
          {
            heading: 'Why the timing is consistent',
            paras: [
              'Whitetail breeding is driven by photoperiod (day length), not weather, so the peak falls at nearly the same dates each year for a given latitude — mid-November across most of the North, later in the Deep South. Weather changes how much deer move within the rut, not when the rut happens.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reading-sign',
    category: 'deer',
    title: 'Reading sign & patterns',
    icon: '🔎',
    summary: 'Rubs, scrapes, trails, and terrain — how to turn sign into a stand location.',
    lessons: [
      {
        id: 'sign-types',
        title: 'What the sign is telling you',
        teaser: 'Not all sign is worth hunting. Learn which to trust.',
        sections: [
          {
            bullets: [
              'Rubs: a buck rubs his antlers on saplings and trees. A line of rubs shows a travel route and often its direction (rubs face the way he came from). Big rubs on big trees usually mean a big buck.',
              'Scrapes: pawed-out dirt under a licking branch, used as a scent bulletin board, mostly before peak rut and mostly at night. A scrape under good cover near a food source is worth watching; isolated field scrapes are usually nocturnal.',
              'Trails: heavier in low cover, lighter in the open. Does and fawns make the main trails; bucks often parallel them downwind.',
              'Beds: oval matted spots, usually in cover with a view and a wind advantage.',
            ],
          },
          {
            heading: 'Terrain features that concentrate movement',
            paras: [
              'Deer take the path of least resistance and the most cover. Pinch points — a fence gap, a creek crossing, the narrow neck of timber between two fields, a saddle in a ridge, an inside corner of a field — funnel movement into a small area. These are where a stand earns its keep, especially during the rut when bucks cruise cover looking for does.',
            ],
          },
        ],
      },
      {
        id: 'patterning',
        title: 'Patterning a specific buck',
        teaser: 'Trail cameras plus conditions turn random photos into a plan.',
        sections: [
          {
            paras: [
              'A pattern is a repeated link between a buck, a place, a time, and a set of conditions. One daylight photo is luck; three daylight photos on cold, north-wind evenings at the same field corner is a pattern you can hunt.',
              "Log every encounter with its weather. Over a season you will see that your bucks favor certain winds, temperatures, and pressure trends — the app's camera insights and the property calibration learn exactly this and nudge your score toward what you actually see.",
            ],
          },
          {
            heading: 'Hunt the first great window',
            paras: [
              'Mature bucks do not tolerate repeated intrusion. When the conditions you have patterned line up — ideally a cold front during the rut — make your move on the first high-odds day rather than burning the spot on marginal days.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'judging-deer',
    category: 'deer',
    title: 'Aging & scoring a buck',
    icon: '📏',
    summary: 'Judge age on the hoof, and understand how antlers are scored.',
    lessons: [
      {
        id: 'aging-on-the-hoof',
        title: 'Aging a buck on the hoof',
        teaser: 'Body shape tells you age better than antlers do.',
        sections: [
          {
            paras: ['Antler size varies with genetics and nutrition, so judge age by body first. Letting young bucks walk is how you grow mature ones.'],
          },
          {
            bullets: [
              '1.5 years: looks like a doe with antlers — thin neck, long legs, no belly sag. Often spikes to small racks.',
              '2.5 years: athletic and lean, some neck swelling in the rut, legs still look long.',
              '3.5 years: deeper chest, muscled neck that blends into the shoulders in the rut, but still a fairly tight waist.',
              '4.5+ years: heavy chest and shoulders, sagging belly, short-looking legs, a thick neck that merges into the body. This is your target.',
            ],
          },
        ],
      },
      {
        id: 'scoring-antlers',
        title: 'How antlers are scored',
        teaser: 'Boone & Crockett / Pope & Young in plain terms.',
        sections: [
          {
            paras: [
              'North American antlers are measured in inches with the Boone & Crockett (gun) and Pope & Young (bow) systems. The idea is simple: add up the antler, with a penalty for how lopsided it is.',
            ],
          },
          {
            heading: 'What gets measured',
            bullets: [
              'Main beam length (each side).',
              'Tine (point) length — each point off the main beam.',
              'Mass — four circumference measurements per beam, between the points.',
              'Inside spread of the main beams (one measurement).',
            ],
          },
          {
            heading: 'Gross vs. net',
            paras: [
              'Gross score adds everything up. Net score subtracts the differences between the matching left and right measurements (and, for typical racks, any abnormal points), rewarding symmetry. A "150-inch" 8-point is a heavy, wide, long-tined deer; most hunters will never need the exact number, but knowing the parts helps you field-judge: look at beam length, tine length, mass, and spread, then add.',
              'Typical frames (matched points) are scored as typical; extra "kicker" or drop points are abnormal and are added for gross but can be deducted for a typical net score, or scored as non-typical.',
            ],
          },
        ],
      },
    ],
  },
  // ------------------------------------------------------------------ turkey
  {
    id: 'turkey-behavior',
    category: 'turkey',
    title: 'Understanding wild turkeys',
    icon: '🦃',
    summary: 'Flock structure, senses, and the daily roost-to-roost routine.',
    lessons: [
      {
        id: 'turkey-basics',
        title: 'How turkeys live',
        teaser: 'Eyesight, pecking order, and why a gobbler hangs up.',
        sections: [
          {
            paras: [
              'Wild turkeys roost in trees at night and fly down at first light. Their defense is phenomenal eyesight — wide, sharp, and good at catching movement — so stillness and camouflage matter far more than scent (they barely smell). If a turkey picks you off, it is almost always because you moved.',
            ],
          },
          {
            heading: 'Flocks and the pecking order',
            bullets: [
              'Spring flocks sort into gobblers (toms), jakes (young males), and groups of hens.',
              'A dominant tom does most of the breeding and gobbling; subordinate toms and jakes hang back.',
              'A gobbler "hangs up" — stops short of your call — most often because in nature the hen comes to him. Beating that instinct (soft calling, going quiet, a decoy, or repositioning) is the core challenge of spring hunting.',
            ],
          },
          {
            heading: 'The daily routine',
            paras: [
              'Gobble on the roost, fly down, strut and breed in the early morning, feed and loaf through midday, feed again in the afternoon, then return near the roost and fly up at dusk. Patterning those movements — especially roost sites and strut zones — is how you kill pressured birds.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'gobbling-cycle',
    category: 'turkey',
    title: 'Gobbling & the breeding cycle',
    icon: '📣',
    summary: 'Why gobbling rises and falls across the spring.',
    lessons: [
      {
        id: 'why-gobbling-changes',
        title: 'Why gobbling changes week to week',
        teaser: 'Henned-up, peak gobble, and the nesting lull explained.',
        sections: [
          {
            bullets: [
              'Early spring: flocks are breaking up but toms are still with hens, so gobbling is sporadic and birds are hard to call — they already have company.',
              'Peak gobble: as hens begin to lay and disperse, toms gobble hardest to locate the remaining hens. Research ties the gobbling peak to the onset of laying.',
              'Nesting lull: once hens are incubating, they leave toms alone mid-morning — lonely gobblers then respond well to calling from mid-morning into early afternoon.',
            ],
          },
          {
            heading: 'Weather and gobbling',
            paras: [
              'Research (e.g., Wightman et al.) found gobbling drops with rain and with wind over about 6 mph, and on warmer-than-usual mornings; clear, calm, cool mornings produce the most gobbling. Rising barometric pressure helps. These are exactly the factors the turkey Huntability score weights.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'turkey-calling',
    category: 'turkey',
    title: 'Calling & setups',
    icon: '🎯',
    summary: 'The core calls, when to use them, and how to set up.',
    lessons: [
      {
        id: 'the-calls',
        title: 'The calls and when to use them',
        teaser: 'Yelp, cluck, purr, cutt, and the locator.',
        sections: [
          {
            bullets: [
              'Yelp: the bread-and-butter call — a series of notes that says "here I am." Soft tree yelps on the roost, plain yelps to work a bird.',
              'Cluck & purr: soft, close-range contentment sounds. Great for a hung-up bird — they say a calm hen is feeding nearby.',
              'Cutt: loud, sharp, excited clucks. Use to strike a gobble or fire up a hot tom; back off once he commits.',
              'Kee-kee: the lost call of young birds, the key to fall flock work.',
              'Locator calls (owl, crow, coyote): shock a tom into gobbling so you can pinpoint him without calling like a hen.',
            ],
          },
          {
            heading: 'How much to call',
            paras: [
              'Match the bird. A fired-up tom on the limb wants to hear excitement; a pressured or hung-up bird usually wants less — go quiet and make him look for you. Over-calling kills more hunts than under-calling.',
            ],
          },
          {
            heading: 'Setting up',
            bullets: [
              'Get as close to the roost as you can without spooking, with a clear path for him to walk to you.',
              'Sit against a tree wider than your shoulders, in shade, and stay still — eyesight is their defense.',
              'Decoys can seal the deal in open ground; in thick woods they can hurt as often as help.',
            ],
          },
        ],
      },
      {
        id: 'judging-gobblers',
        title: 'Jake or tom? Judging a gobbler',
        teaser: 'Beard, spurs, and fan tell you age.',
        sections: [
          {
            bullets: [
              'Jake (1 year): short beard (a few inches, often a stub), nub spurs, and a fan with the middle tail feathers taller than the rest.',
              'Mature tom (2+ years): a 9–11"+ beard, curved spurs an inch or longer (longer and sharper with age), a full even fan, and a bright red/white/blue head when strutting.',
              'Spurs are the best age indicator: ~1/2" = jake, ~1" = 2-year-old, 1 1/4"+ and hooked = 3+ years.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'fall-turkey',
    category: 'turkey',
    title: 'Fall turkeys',
    icon: '🍂',
    summary: 'A different game: flocks, food, and the scatter.',
    lessons: [
      {
        id: 'fall-tactics',
        title: 'Hunting fall flocks',
        teaser: 'Scatter and recall, or pattern the food.',
        sections: [
          {
            paras: [
              'Fall and winter turkeys run in flocks and are driven by food, not breeding. Two approaches work: pattern a flock between roost and food and set up on the route, or deliberately scatter a flock and call it back together.',
            ],
          },
          {
            heading: 'The scatter',
            paras: [
              'Bust a flock so birds fly in different directions, then set up where they scattered and wait 20–40 minutes. As they try to regroup, imitate the lost calls — kee-kee runs for young birds, assembly yelps for the group. Copy whatever you hear coming back.',
            ],
          },
        ],
      },
    ],
  },
  // ------------------------------------------------------------------ the score
  {
    id: 'how-score-works',
    category: 'score',
    title: 'How the Huntability score works',
    icon: '⭐',
    summary: 'What goes into the 1–10 rating and why some days beat others.',
    lessons: [
      {
        id: 'score-model',
        title: 'What the score is actually measuring',
        teaser: 'Time of day × weather × season × hunting pressure — weighted by what matters when.',
        sections: [
          {
            paras: [
              'Each hour is scored 0–10 by multiplying four things: how active deer or turkeys are at that time of day, how suitable the weather is, a season multiplier (the rut, or peak gobbling), and a hunting-pressure factor. Every factor shows its own reason so you can see why — not just a number.',
            ],
          },
          {
            heading: 'What matters most changes with the season',
            bullets: [
              'In the rut, timing dominates — bucks move in almost any weather, so a mediocre forecast still rates well.',
              'In the early and late season, movement is food-and-cold driven, so temperature and cold fronts carry the most weight, and afternoons out-rate mornings.',
              'The moon is deliberately tiny: GPS-collar studies find it changes movement by only a few yards an hour.',
              'Hunting pressure (weekends, opening weekend, public land) lowers daylight movement, most at midday and least at dawn and dusk.',
            ],
          },
          {
            heading: 'It learns your property',
            paras: [
              "Once you have logged enough daylight trail-cam sightings, the app learns which pressure and temperature conditions actually produce daylight deer at your place and gently nudges the score to match. Your own data beats any general model — so run cameras and log your hunts.",
            ],
          },
          {
            heading: 'Why a high score can still be slow',
            paras: [
              'The score is the odds, not a promise. Deer hunting is high-variance: a great day can blank and a poor day can surprise you. Over a season, hunting the high-scoring windows puts more deer in front of you — but any single sit is still a roll of the dice. Use the score to decide when to spend your best sits, not to guarantee a result.',
            ],
          },
        ],
      },
    ],
  },
];

export const LEARN_CATEGORY_LABEL: Record<LearnCategory, string> = {
  deer: 'Deer',
  turkey: 'Turkey',
  score: 'The score',
};

export function topicsByCategory(cat: LearnCategory): LearnTopic[] {
  return LEARN_TOPICS.filter((t) => t.category === cat);
}
