import { describe, expect, it } from 'vitest';
import { LEARN_TOPICS, topicsByCategory } from './learn';

describe('Learn content library', () => {
  it('has unique topic and lesson ids', () => {
    const topicIds = LEARN_TOPICS.map((t) => t.id);
    expect(new Set(topicIds).size).toBe(topicIds.length);
    const lessonIds = LEARN_TOPICS.flatMap((t) => t.lessons.map((l) => `${t.id}/${l.id}`));
    expect(new Set(lessonIds).size).toBe(lessonIds.length);
  });

  it('covers deer, turkey and the score, with real content in every lesson', () => {
    for (const cat of ['deer', 'turkey', 'score'] as const) expect(topicsByCategory(cat).length).toBeGreaterThan(0);
    for (const t of LEARN_TOPICS) {
      expect(t.lessons.length).toBeGreaterThan(0);
      for (const l of t.lessons) {
        expect(l.title.length).toBeGreaterThan(0);
        expect(l.sections.length).toBeGreaterThan(0);
        // each lesson says something — at least one paragraph or bullet list with text
        const hasText = l.sections.some((s) => (s.paras?.some((p) => p.length > 20) ?? false) || (s.bullets?.some((b) => b.length > 10) ?? false));
        expect(hasText, `${t.id}/${l.id} has content`).toBe(true);
      }
    }
  });
});
