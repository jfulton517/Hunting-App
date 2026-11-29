import { useState } from 'react';
import { bowTips, isBow, TOPIC_NAME, type BowTopic } from '../lib/bowTips';
import { useData } from '../lib/data/store';
import type { Species } from '../lib/scoring';

const ORDER: BowTopic[] = ['season', 'setup', 'shot', 'calling', 'decoy', 'gear', 'practice', 'recovery'];

/** Bow hunting tips for this species, season phase, and the hunter's methods and experience. */
export function BowTipsCard({ species, phaseKey, phaseName, initialOpen = false }: { species: Species; phaseKey: string; phaseName: string; initialOpen?: boolean }) {
  const { settings } = useData();
  const weapon = species === 'deer' ? settings.deerWeapon : settings.turkeyWeapon;
  const [open, setOpen] = useState(initialOpen);
  const tips = bowTips({ species, weapon, phaseKey, methods: species === 'deer' ? settings.deerMethods : settings.turkeyMethods, skill: settings.callingSkill });
  if (!isBow(weapon)) return null;
  const topics = ORDER.filter((t) => tips.some((x) => x.topic === t));
  return (
    <section className="card bow-tips">
      <button className="collapse-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <h3>🏹 Bow hunting tips: {species === 'deer' ? 'whitetail' : 'spring turkey'}</h3>
        <span className="muted">{open ? '▴' : '▾'}</span>
      </button>
      {!open && <p className="small muted">{tips.length} tips for {phaseName.toLowerCase()}, matched to your tactics in Account → How I hunt.</p>}
      {open &&
        topics.map((t) => (
          <div key={t}>
            <h4>{TOPIC_NAME[t]}</h4>
            <ul className="tips">
              {tips
                .filter((x) => x.topic === t)
                .map((x) => (
                  <li key={x.id}>{x.text}</li>
                ))}
            </ul>
          </div>
        ))}
    </section>
  );
}
