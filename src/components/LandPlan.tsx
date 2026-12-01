// Land management coach for owners and lease holders: what to do this month and through the
// year to hold more deer and turkeys, tailored to the property's acres and habitat.
import { useMemo, useState } from 'react';
import { useData } from '../lib/data/store';
import type { SavedPlace } from '../lib/data/types';
import { huntHours, seenCount } from '../lib/huntStats';
import { BLOCKS, dataNotes, HABITAT_LABEL, sizeGuide, thisMonth, TOPIC_LABEL, yearPlan, type RankedTip } from '../lib/landManagement';

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function TipBody({ t }: { t: RankedTip }) {
  return (
    <>
      <p>{t.body}</p>
      {t.leaseNote && <p className="small warn-text">{t.leaseNote}</p>}
      {t.legal && <p className="small muted">⚖️ {t.legal}</p>}
    </>
  );
}

export function LandPlan({ place, species }: { place: SavedPlace; species: 'deer' | 'turkey' }) {
  const { rows } = useData();
  const month = new Date().getMonth() + 1;
  const profile = useMemo(() => ({ role: place.manager ?? 'owner', acres: place.acres ?? null, habitat: place.habitat ?? [] }), [place]);
  const now = useMemo(() => thisMonth(profile, species, month, place.lat), [profile, species, month, place.lat]);
  const plan = useMemo(() => yearPlan(profile, species, place.lat), [profile, species, place.lat]);
  const currentBlock = BLOCKS.find((b) => b.months.includes(month))?.key;
  const [openTip, setOpenTip] = useState<string | null>(null);

  // What the app already knows about this property.
  const notes = useMemo(() => {
    const standIds = new Set(rows.stands.filter((s) => s.place_id === place.id).map((s) => s.id));
    const hunts = rows.hunts.filter((h) => h.ended_at && h.species === species && h.stand_id && standIds.has(h.stand_id));
    const hours = hunts.reduce((s, h) => s + huntHours(h), 0);
    const seen = hunts.reduce((s, h) => s + seenCount(h), 0);
    return dataNotes({
      species,
      sits: hunts.length,
      seenPerHour: hours > 0 ? seen / hours : null,
      roostsMarked: rows.marks.filter((m) => m.kind === 'roost' && (m.place_id === place.id || m.place_id == null)).length,
      standsWithoutLocation: rows.stands.filter((s) => s.place_id === place.id && (s.lat == null || s.lon == null)).length,
      camerasCount: rows.cameras.filter((c) => c.place_id === place.id).length,
    });
  }, [rows, place, species]);
  const numbers = sizeGuide(place.acres ?? null, species);

  return (
    <div className="land-plan">
      <section className="card">
        <h3>Land plan · {place.name}</h3>
        <p className="small muted">
          {place.manager === 'lease' ? 'Lease holder' : 'Owner'}
          {place.acres ? ` · ${place.acres} acres` : ''}
          {place.habitat?.length ? ` · ${place.habitat.map((h) => HABITAT_LABEL[h].toLowerCase()).join(', ')}` : ''}
          {' · '}
          {species === 'turkey' ? 'Managing for wild turkeys' : 'Managing for whitetails'}. Switch 🦌/🦃 at the top for the other.
        </p>
        {!place.habitat?.length && <p className="small">Add your acres and what’s on the property in Account → Hunting places for advice that fits your ground.</p>}
      </section>

      <section className="card">
        <h3>This month: {MONTH[month - 1]}</h3>
        {now.length === 0 && <p className="small muted">A quiet month for habitat work. Look ahead in the year plan below.</p>}
        {now.map((t, i) => (
          <details key={t.id} className="land-tip" open={i === 0}>
            <summary>
              <span className="pill">{TOPIC_LABEL[t.topic]}</span>
              <strong>{t.title}</strong>
            </summary>
            <TipBody t={t} />
          </details>
        ))}
      </section>

      {(numbers.length > 0 || notes.length > 0) && (
        <section className="card">
          <h3>For your property</h3>
          <ul className="tips">
            {numbers.map((n) => (
              <li key={n}>{n}</li>
            ))}
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h3>Year plan</h3>
        <p className="small muted">Off-season work is what sets up a good season. Here’s the year at a glance.</p>
        {plan.map(({ block, tips }) => (
          <details key={block.key} className="land-block" open={block.key === currentBlock}>
            <summary>
              <strong>{block.name}</strong>
              {block.key === currentBlock && <span className="pill phase">Now</span>}
              <span className="small muted tip-count">{tips.length}</span>
            </summary>
            {tips.map((t) => (
              <div key={t.id} className="land-row">
                <button type="button" className="land-row-head" onClick={() => setOpenTip(openTip === `${block.key}:${t.id}` ? null : `${block.key}:${t.id}`)} aria-expanded={openTip === `${block.key}:${t.id}`}>
                  <span>{t.title}</span>
                  <span className="small muted">{TOPIC_LABEL[t.topic]}</span>
                </button>
                {openTip === `${block.key}:${t.id}` && <TipBody t={t} />}
              </div>
            ))}
          </details>
        ))}
      </section>
      <p className="small muted">General guidance from state wildlife agencies, extension services, the National Deer Association and the NWTF. For a plan made for your ground, ask your state wildlife agency about a free private-lands biologist visit.</p>
    </div>
  );
}
