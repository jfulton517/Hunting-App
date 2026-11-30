// What changes between deer mode and turkey mode: names, photo tags, and which animals count.
import type { AnimalKind, Deer } from './data/types';

export type Mode = 'deer' | 'turkey';

export const TURKEY_KINDS: AnimalKind[] = ['tom', 'jake', 'hen', 'poult', 'turkey'];
export const isTurkeyKind = (k: AnimalKind) => TURKEY_KINDS.includes(k);
export const isGobblerKind = (k: AnimalKind) => k === 'tom' || k === 'jake';

export const KIND_LABEL: Record<AnimalKind, string> = {
  buck: 'Buck',
  doe: 'Doe',
  fawn: 'Fawn',
  turkey: 'Turkey',
  tom: 'Tom (longbeard)',
  jake: 'Jake',
  hen: 'Hen',
  poult: 'Poults',
  other: 'Other animal',
  none: 'Empty / false trigger',
  unknown: 'Not sure',
};

/** Photo tags, in the order that suits the mode. */
export function kindOptions(mode: Mode): { value: AnimalKind; label: string }[] {
  const order: AnimalKind[] = mode === 'turkey' ? ['tom', 'jake', 'hen', 'poult', 'buck', 'doe', 'other', 'none', 'unknown'] : ['buck', 'doe', 'fawn', 'turkey', 'other', 'none', 'unknown'];
  return order.map((value) => ({ value, label: KIND_LABEL[value] }));
}

/** Which named-animal profiles fit a photo tag (and the sex for a new profile). */
export function profileSexFor(kind: AnimalKind): Deer['sex'] | null {
  if (kind === 'buck') return 'buck';
  if (kind === 'doe') return 'doe';
  if (kind === 'tom' || kind === 'jake') return 'tom';
  return null;
}

/** Turkey age classes stored as years: jake (1), 2-year-old, longbeard (3+). */
export const TURKEY_AGES: { years: number; label: string }[] = [
  { years: 1, label: 'Jake (1 yr)' },
  { years: 2, label: '2-year-old' },
  { years: 3, label: 'Longbeard (3+)' },
];
export function turkeyAgeLabel(years: number | null | undefined): string {
  if (years == null) return 'Age unknown';
  return years <= 1 ? 'Jake' : years < 3 ? '2-year-old' : 'Longbeard';
}

/** Rough age from beard and spur length (most reliable from spurs). */
export function estimateTurkeyAge(beardIn: number | null | undefined, spurIn: number | null | undefined): number | null {
  if (spurIn != null && spurIn > 0) return spurIn < 0.5 ? 1 : spurIn < 1 ? 2 : 3;
  if (beardIn != null && beardIn > 0) return beardIn < 5 ? 1 : beardIn < 9 ? 2 : 3;
  return null;
}
