// Pre-hunt gear checklist for the hunter's weapon, species, tactics and the day (gun season,
// tree stand or blind). Short items to tick off at the truck.
import type { DeerMethod, TurkeyMethod } from './data/types';
import type { Species } from './scoring';
import { isArchery, type Weapon } from './weapons';

export interface GearItem {
  group: 'Legal' | 'Weapon' | 'Safety' | 'Calls & decoys' | 'Comfort';
  text: string;
}

export function gearList(o: { weapon: Weapon; species: Species; methods: (DeerMethod | TurkeyMethod)[]; gunSeason: boolean; standKind: 'stand' | 'blind' | null; cold: boolean }): GearItem[] {
  const out: GearItem[] = [];
  const add = (group: GearItem['group'], text: string) => out.push({ group, text });
  // Legal
  add('Legal', `Hunting license${o.species === 'turkey' ? ', turkey' : ', big game/deer'} tags, and a way to check in your harvest (app or card)`);
  if (o.species === 'deer' && (o.gunSeason || !isArchery(o.weapon))) add('Legal', 'Blaze orange hat and vest (required during gun seasons in most states, even for bowhunters)');
  // Weapon
  switch (o.weapon) {
    case 'compound':
      add('Weapon', 'Bow, release (and a spare), quiver with sharp broadheads');
      add('Weapon', 'Rangefinder; check sight pins and peep');
      break;
    case 'recurve':
    case 'longbow':
      add('Weapon', 'Bow, finger tab or glove, armguard, quiver with sharp broadheads');
      add('Weapon', 'String silencers on; spare string in the pack');
      break;
    case 'crossbow':
      add('Weapon', 'Crossbow, bolts with broadheads, cocking device or rope');
      add('Weapon', 'Discharge bolt or target to uncock at the end of the hunt');
      break;
    case 'rifle':
      add('Weapon', 'Rifle (zero checked), ammunition, shooting sticks or bipod');
      add('Weapon', 'Binoculars and a rangefinder');
      break;
    case 'muzzleloader':
      add('Weapon', 'Muzzleloader, powder/pellets, bullets, primers or caps');
      add('Weapon', 'Speed loaders, ramrod, muzzle tape, and a discharger or plan to unload safely');
      break;
    case 'shotgun':
      add('Weapon', o.species === 'turkey' ? 'Shotgun, patterned turkey loads, turkey choke' : 'Shotgun with slugs (rifled barrel or choke), sights checked');
      break;
  }
  if (isArchery(o.weapon)) add('Weapon', 'Bow hanger, pull-up rope, and arrow/bolt tracking tape or lighted nocks');
  // Calls & decoys
  if (o.species === 'turkey') {
    const calls = [o.methods.includes('box') && 'box call', o.methods.includes('slate') && 'slate/pot call and striker', o.methods.includes('mouth') && 'mouth calls', o.methods.includes('locator') && 'owl/crow locator'].filter(Boolean);
    if (calls.length) add('Calls & decoys', `Calls: ${calls.join(', ')}`);
    if (o.methods.includes('decoy')) add('Calls & decoys', 'Decoys and stakes (carry them in a blaze-orange bag)');
    if (o.methods.includes('blind') || isArchery(o.weapon)) add('Calls & decoys', 'Pop-up blind, stool, black shirt, face mask and gloves');
    else add('Calls & decoys', 'Face mask, gloves and a seat cushion');
  } else {
    const calls = [o.methods.includes('rattle') && 'rattling antlers or bag', o.methods.includes('grunt') && 'grunt tube and doe bleat can'].filter(Boolean);
    if (calls.length) add('Calls & decoys', `Calls: ${calls.join(', ')}`);
    if (o.methods.includes('decoy')) add('Calls & decoys', 'Deer decoy (scent-free gloves to handle it)');
    if (o.methods.includes('scent') || o.methods.includes('mock_scrape')) add('Calls & decoys', 'Scents or drag rope, wicks, rubber gloves');
  }
  // Safety
  if (o.standKind === 'stand') add('Safety', 'Full-body harness and lifeline or tree strap; check stand straps');
  add('Safety', 'Headlamp, knife, charged phone, small first-aid kit. Tell someone where you will be.');
  add('Safety', o.species === 'deer' ? 'Field-dressing gloves, drag rope, and flagging tape for blood trails' : 'Tag and a game bag; never carry a bird or fan in the open');
  // Comfort
  if (o.cold) add('Comfort', 'Warm layers carried in, hand warmers, insulated boots');
  add('Comfort', 'Water and snacks for a long sit');
  return out;
}
