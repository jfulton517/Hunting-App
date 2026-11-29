// Which bucks count as "mature" (worth targeting), from an age in years or the older age class.
import type { AgeClass, AiResult, Deer, Sighting } from './data/types';

export const AGE_OPTIONS = [1.5, 2.5, 3.5, 4.5, 5.5, 6.5] as const;

/** Age in years implied by an age class (midpoint used when no exact age is known). */
const CLASS_AGE: Record<AgeClass, number | null> = { young: 2, 'mid-age': 3.5, mature: 4.5, unknown: null };

export function deerAge(d: Pick<Deer, 'age_class'> & { age_years?: number | null }): number | null {
  return d.age_years ?? CLASS_AGE[d.age_class];
}

export function aiAge(ai: AiResult | null | undefined): number | null {
  if (!ai) return null;
  return ai.age_estimate_years ?? CLASS_AGE[ai.age_class];
}

export function ageLabel(age: number | null): string {
  if (age == null) return 'Age unknown';
  return age >= 6.5 ? '6.5+ yrs' : `${age} yrs`;
}

/** Age class to store alongside an exact age, so older screens still read it. */
export function classForAge(age: number | null): AgeClass {
  if (age == null) return 'unknown';
  return age < 3 ? 'young' : age < 4.5 ? 'mid-age' : 'mature';
}

export function isMatureDeer(d: Deer, minAge: number): boolean {
  const a = deerAge(d);
  return d.sex === 'buck' && a != null && a >= minAge;
}

/**
 * Is this photo a mature buck? Uses the tagged deer's age when the photo is assigned to one,
 * otherwise the AI's estimate for an untagged buck photo.
 */
export function isMatureSighting(s: Sighting, deerById: Map<string, Deer>, minAge: number): boolean {
  if (s.deer_id) {
    const d = deerById.get(s.deer_id);
    if (d) return isMatureDeer(d, minAge);
  }
  if (s.kind !== 'buck' && s.ai?.primary_kind !== 'buck') return false;
  const a = aiAge(s.ai);
  return a != null && a >= minAge;
}
