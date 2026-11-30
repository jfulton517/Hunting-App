// What to do after a harvest so the meat stays good: tag and check-in, field dressing, how fast it
// needs to cool for the temperature outside, and processing. Bacteria grow fast above 40°F, so
// the warmer it is, the faster the meat has to be cooled.

export interface CareStep {
  text: string;
  urgent?: boolean;
}

export interface CareSection {
  title: string;
  steps: CareStep[];
}

export interface MeatCare {
  /** How fast to cool, for the temperature right now */
  urgency: 'hot' | 'warm' | 'cool' | 'cold' | 'unknown';
  headline: string;
  sections: CareSection[];
}

export function meatCare(species: 'deer' | 'turkey', tempF: number | null): MeatCare {
  const t = tempF;
  const urgency: MeatCare['urgency'] = t == null ? 'unknown' : t >= 60 ? 'hot' : t >= 45 ? 'warm' : t > 32 ? 'cool' : 'cold';
  const deg = t == null ? '' : ` (${Math.round(t)}°F)`;

  if (species === 'turkey') {
    const cool =
      urgency === 'hot' || urgency === 'warm'
        ? `Warm day${deg}: get the bird in a cooler on ice within an hour or two. Don't leave it in a hot truck or vest.`
        : `Cool enough${deg} to get home first, but get him gutted or breasted and chilled within a few hours.`;
    return {
      urgency,
      headline: urgency === 'hot' || urgency === 'warm' ? 'Get him cool fast' : 'Clean and chill him today',
      sections: [
        {
          title: 'Right now',
          steps: [
            { text: 'Tag him before you move him, and report or check in the harvest the way your state requires (often the same day).', urgent: true },
            { text: 'Carry him wrapped in blaze orange, or in a vest with the fan and head covered, so no one mistakes him for a live bird.' },
            { text: 'Take your photos and measure beard and spurs now, before he stiffens.' },
          ],
        },
        {
          title: 'Within a few hours',
          steps: [
            { text: cool, urgent: urgency === 'hot' || urgency === 'warm' },
            { text: 'Field dress (remove the entrails and crop) if you will keep the whole bird; or breast him out and take the legs and thighs (great for slow cooking).' },
            { text: 'Keep the meat clean and dry. Rinse out shot, feathers and blood, pat dry, and keep it off melting ice water in a bag.' },
          ],
        },
        {
          title: 'Processing',
          steps: [
            { text: 'Skinning is quickest; pluck (dry, or after a scald) if you want to roast him whole with the skin on.' },
            { text: 'Pick out shot and feathers from the meat. Wild turkey breast is lean, so brine or cook it gently to avoid drying it out.' },
            { text: 'Refrigerate and cook within 2–3 days, or vacuum-seal and freeze (good for up to a year).' },
          ],
        },
      ],
    };
  }

  const coolText = {
    hot: `Warm day${deg}: the meat must be cooled within 1–2 hours. Field dress right away, skin and quarter it, and get the quarters on ice in coolers. Don't hang it overnight.`,
    warm: `Mild day${deg}: cool it within about 3–4 hours. Skin it to let heat out, and quarter it onto ice or into a walk-in cooler unless the night will be below 40°F.`,
    cool: `Cool day${deg}: you have a few hours. Prop the cavity open so it cools. It can hang overnight if it stays between 34°F and 40°F; if it will be warmer, quarter it onto ice.`,
    cold: `Cold day${deg}: cooling is easy. Hang it, but keep it from freezing solid before it's skinned and processed (frozen-then-thawed carcasses are tougher to work).`,
    unknown: 'Cool the carcass below 40°F within a few hours. If it is warmer than that, skin it, quarter it, and get the quarters on ice.',
  }[urgency];

  return {
    urgency,
    headline: urgency === 'hot' ? 'Get the meat cool fast' : urgency === 'warm' ? 'Cool the meat within a few hours' : 'Take care of the meat',
    sections: [
      {
        title: 'Right now',
        steps: [
          { text: 'Tag the deer before you move it, and check it in the way your state requires (many states want it the same day, before processing).', urgent: true },
          { text: 'Take your photos, then field dress as soon as you can: a gutted deer cools far faster. Cut carefully around the bladder and intestines so you don\'t taint the meat.', urgent: urgency === 'hot' || urgency === 'warm' },
          { text: 'Mark where it fell on the map, and pack out your gut bags, gloves and flagging.' },
        ],
      },
      {
        title: 'Within a few hours',
        steps: [
          { text: coolText, urgent: urgency === 'hot' || urgency === 'warm' },
          { text: 'Keep the meat clean, cool and dry. Wipe off hair and dirt, trim any gut-shot or bloodshot meat, and keep it out of standing meltwater (use bags or a drain plug).' },
          { text: 'In a CWD zone, follow the carcass-transport rules (usually: debone or quarter before leaving the area, and leave the head and spine) and consider testing before you eat it.' },
        ],
      },
      {
        title: 'Processing',
        steps: [
          { text: 'Aging: 3–7 days at 34–40°F makes venison more tender; skip aging on warm days or for gut-shot deer.' },
          { text: 'Butcher or take it to a processor within a few days. Trim fat and silver skin (venison fat goes rancid), and save the tenderloins and backstraps whole.' },
          { text: 'Wrap airtight (vacuum-seal or freezer paper), label with cut and date, and freeze at 0°F; it keeps 9–12 months.' },
        ],
      },
    ],
  };
}
