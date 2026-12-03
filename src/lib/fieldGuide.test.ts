import { describe, expect, it } from 'vitest';
import { FIELD_KEYS, type KeyResult } from './fieldGuide';
import { DETAILS } from './scouting';
import { MARK_INFO } from './tracking';

describe('field guide', () => {
  for (const k of FIELD_KEYS)
    it(`${k.title}: every answer leads somewhere real`, () => {
      expect(k.steps[k.start]).toBeTruthy();
      for (const step of Object.values(k.steps))
        for (const o of step.options) {
          if (typeof o.next === 'string') {
            expect(k.steps[o.next], `${k.id} → ${o.next}`).toBeTruthy();
            continue;
          }
          const r: KeyResult = o.next;
          if (r.kind) expect(MARK_INFO[r.kind]).toBeTruthy();
          // A detail must be one the find offers (so it shows as picked).
          if (r.detail) {
            const options = r.kind ? DETAILS[r.kind] : DETAILS.acorns_white;
            expect(options, `${k.id}: ${r.detail}`).toContain(r.detail);
          }
        }
    });
});
