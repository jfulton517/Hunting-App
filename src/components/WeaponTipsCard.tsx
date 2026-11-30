import { useState } from 'react';
import { huntTips, TOPIC_NAME, type BowTopic } from '../lib/bowTips';
import { useData } from '../lib/data/store';
import type { Species } from '../lib/scoring';
import { WEAPONS } from '../lib/weapons';

const ORDER: BowTopic[] = ['season', 'setup', 'shot', 'calling', 'decoy', 'gear', 'practice', 'recovery'];

/** Hunting tips for the hunter's weapon (compound, traditional, crossbow, rifle, muzzleloader or shotgun), species and season. */
export function WeaponTipsCard({ species, phaseKey, phaseName, initialOpen = false }: { species: Species; phaseKey: string; phaseName: string; initialOpen?: boolean }) {
  const { settings } = useData();
  const weapon = species === 'deer' ? settings.deerWeapon : settings.turkeyWeapon;
  const [open, setOpen] = useState(initialOpen);
  const tips = huntTips({ species, weapon, phaseKey, methods: species === 'deer' ? settings.deerMethods : settings.turkeyMethods, skill: settings.callingSkill });
  if (!tips.length) return null;
  const info = WEAPONS[weapon];
  const name = species === 'deer' && weapon === 'shotgun' ? 'Shotgun (slugs)' : info.label;
  const topics = ORDER.filter((t) => tips.some((x) => x.topic === t));
  return (
    <section className="card bow-tips">
      <button className="collapse-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <h3>
          {info.icon} {name} tips: {species === 'deer' ? 'whitetail' : 'spring turkey'}
        </h3>
        <span className="muted">{open ? '▴' : '▾'}</span>
      </button>
      {!open && <p className="small muted">{tips.length} tips for {phaseName.toLowerCase()}, matched to your weapon and tactics in Account → How I hunt.</p>}
      {open &&
        topics.map((t, i) => (
          <details key={t} className="tip-topic" open={i === 0}>
            <summary>
              <h4>{TOPIC_NAME[t]}</h4>
              <span className="small muted tip-count">{tips.filter((x) => x.topic === t).length}</span>
            </summary>
            <ul className="tips">
              {tips
                .filter((x) => x.topic === t)
                .map((x) => (
                  <li key={x.id}>{x.text}</li>
                ))}
            </ul>
          </details>
        ))}
    </section>
  );
}
