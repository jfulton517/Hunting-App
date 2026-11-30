import { useEffect, useRef, useState } from 'react';
import { onHarvest, type HarvestEvent } from '../lib/celebrate';
import { meatCare } from '../lib/meatCare';

const COLORS = ['#e8893a', '#ffd60a', '#60be6e', '#6fb3ff', '#ff6b6b', '#ffffff', '#c77dff'];

/** A short confetti burst on a canvas (skipped when the phone asks for reduced motion). */
function Confetti() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = (c.width = window.innerWidth * dpr);
    const H = (c.height = window.innerHeight * dpr);
    const parts = Array.from({ length: 160 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return {
        x: fromLeft ? W * 0.1 : W * 0.9,
        y: H * 0.75,
        vx: (fromLeft ? 1 : -1) * (3 + Math.random() * 9) * dpr,
        vy: -(10 + Math.random() * 12) * dpr,
        r: (4 + Math.random() * 5) * dpr,
        a: Math.random() * Math.PI,
        va: (Math.random() - 0.5) * 0.3,
        color: COLORS[i % COLORS.length],
        shape: i % 3,
      };
    });
    let raf = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vy += 0.32 * dpr;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.a += p.va;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t / 3200);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillStyle = p.color;
        if (p.shape === 0) ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
        else if (p.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, p.r / 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-p.r / 3, -p.r, p.r / 1.5, p.r * 2);
        ctx.restore();
      }
      if (t < 3200) raf = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="confetti" aria-hidden />;
}

/** Listens for harvests anywhere in the app: confetti, congratulations, and meat-care steps. */
export function HarvestCelebration({ tempF }: { tempF: number | null }) {
  const [event, setEvent] = useState<HarvestEvent | null>(null);
  const [burst, setBurst] = useState(0);
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(
    () =>
      onHarvest((e) => {
        setEvent(e);
        setDone({});
        setBurst((b) => b + 1);
        if ('vibrate' in navigator) navigator.vibrate?.([60, 40, 60, 40, 120]);
      }),
    [],
  );
  if (!event) return null;
  const care = meatCare(event.species, tempF);
  return (
    <>
      {burst > 0 && <Confetti key={burst} />}
      <div className="harvest-backdrop" role="dialog" aria-modal="true" aria-label="Harvest logged">
        <div className="harvest-card card">
          <div className="harvest-hero">
            <div className="harvest-emoji">{event.species === 'turkey' ? '🦃' : '🦌'}</div>
            <h2>Congratulations!</h2>
            <p className="small muted">{event.label ?? (event.species === 'turkey' ? 'Tom down. Nice work.' : 'Deer down. Well earned.')}</p>
          </div>
          <div className={`harvest-urgency ${care.urgency}`}>
            <strong>{care.headline}</strong>
          </div>
          {care.sections.map((sec) => (
            <div key={sec.title} className="harvest-section">
              <h4>{sec.title}</h4>
              {sec.steps.map((st) => (
                <label key={st.text} className={`check small ${st.urgent ? 'urgent' : ''}`}>
                  <input type="checkbox" checked={!!done[st.text]} onChange={(e) => setDone({ ...done, [st.text]: e.target.checked })} /> {st.text}
                </label>
              ))}
            </div>
          ))}
          <p className="small muted">Rules on tagging, check-in and moving carcasses vary by state. Check your state's guide.</p>
          <button className="btn primary block" onClick={() => setEvent(null)}>
            Done
          </button>
        </div>
      </div>
    </>
  );
}
