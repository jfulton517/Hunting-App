// Weapons a hunter can choose, and what each means for range, legality and tactics.
import type { Species } from './scoring';

export type Weapon = 'compound' | 'recurve' | 'longbow' | 'crossbow' | 'rifle' | 'muzzleloader' | 'shotgun';

export interface WeaponInfo {
  label: string;
  icon: string;
  archery: boolean;
  /** Recurve and longbow */
  traditional: boolean;
  /** Typical ethical maximum, yards */
  yards: Record<Species, number>;
  species: Species[];
}

export const WEAPONS: Record<Weapon, WeaponInfo> = {
  compound: { label: 'Compound bow', icon: '🏹', archery: true, traditional: false, yards: { deer: 30, turkey: 20 }, species: ['deer', 'turkey'] },
  recurve: { label: 'Recurve', icon: '🏹', archery: true, traditional: true, yards: { deer: 20, turkey: 15 }, species: ['deer', 'turkey'] },
  longbow: { label: 'Longbow', icon: '🏹', archery: true, traditional: true, yards: { deer: 18, turkey: 12 }, species: ['deer', 'turkey'] },
  crossbow: { label: 'Crossbow', icon: '🎯', archery: true, traditional: false, yards: { deer: 40, turkey: 30 }, species: ['deer', 'turkey'] },
  rifle: { label: 'Rifle', icon: '🎯', archery: false, traditional: false, yards: { deer: 250, turkey: 0 }, species: ['deer'] },
  muzzleloader: { label: 'Muzzleloader', icon: '💨', archery: false, traditional: false, yards: { deer: 125, turkey: 0 }, species: ['deer'] },
  /** Slugs for deer, shot for turkey */
  shotgun: { label: 'Shotgun', icon: '🔫', archery: false, traditional: false, yards: { deer: 75, turkey: 40 }, species: ['deer', 'turkey'] },
};

export const WEAPON_ORDER: Weapon[] = ['compound', 'recurve', 'longbow', 'crossbow', 'rifle', 'muzzleloader', 'shotgun'];

export const isArchery = (w: Weapon) => WEAPONS[w]?.archery ?? false;
/** Weapons you draw by hand (not crossbows). */
export const isHandBow = (w: Weapon) => w === 'compound' || w === 'recurve' || w === 'longbow';
export const weaponLabel = (w: Weapon) => WEAPONS[w]?.label ?? w;

/** Older saved settings used "bow"; treat it as a compound. */
export function normalizeWeapon(w: unknown, species: Species): Weapon {
  if (w === 'bow') return 'compound';
  if (typeof w === 'string' && w in WEAPONS && WEAPONS[w as Weapon].species.includes(species)) return w as Weapon;
  return species === 'deer' ? 'compound' : 'shotgun';
}
