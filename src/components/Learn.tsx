import { useState } from 'react';
import { LEARN_CATEGORY_LABEL, topicsByCategory, type LearnCategory, type Lesson } from '../lib/learn';

function LessonBody({ lesson }: { lesson: Lesson }) {
  return (
    <div className="lesson-body">
      {lesson.sections.map((s, i) => (
        <div key={i} className="lesson-section">
          {s.heading && <h5>{s.heading}</h5>}
          {s.paras?.map((p, j) => (
            <p key={j}>{p}</p>
          ))}
          {s.bullets && (
            <ul>
              {s.bullets.map((b, j) => (
                <li key={j}>{b}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

export function Learn({ initialCategory = 'deer' }: { initialCategory?: LearnCategory }) {
  const [cat, setCat] = useState<LearnCategory>(initialCategory);
  const topics = topicsByCategory(cat);

  return (
    <section className="learn">
      <div className="card learn-intro">
        <h2>Learn</h2>
        <p className="muted">Short, practical lessons on how deer and turkeys act and why, how to read sign and judge animals, and how the Huntability score works. Everything here works offline.</p>
      </div>

      <div className="seg learn-cats">
        {(['deer', 'turkey', 'score'] as const).map((c) => (
          <button key={c} className={cat === c ? 'active' : ''} onClick={() => setCat(c)}>
            {LEARN_CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      {topics.map((topic) => (
        <div key={topic.id} className="card learn-topic">
          <div className="learn-topic-head">
            <span className="learn-topic-icon" aria-hidden>
              {topic.icon}
            </span>
            <div>
              <h3>{topic.title}</h3>
              <p className="small muted">{topic.summary}</p>
            </div>
          </div>
          {topic.lessons.map((lesson) => (
            <details key={lesson.id} className="learn-lesson">
              <summary>
                <span className="learn-lesson-title">{lesson.title}</span>
                <span className="small muted learn-lesson-teaser">{lesson.teaser}</span>
              </summary>
              <LessonBody lesson={lesson} />
            </details>
          ))}
        </div>
      ))}
    </section>
  );
}
