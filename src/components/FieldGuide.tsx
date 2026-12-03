// Field guide sheet: pick a question ("White oak or red oak?"), answer a step or two by what you
// see, and log the answer at your spot. Drawings are inline so it all works with no signal.
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { MarkKind } from '../lib/data/types';
import { FIELD_KEYS, keysFor, type FieldKey, type KeyResult, type Pic } from '../lib/fieldGuide';
import { GROUP_LABEL, type ScoutGroup, type Species } from '../lib/scouting';
import { MARK_INFO } from '../lib/tracking';

const LEAF = { fill: 'rgba(120,160,70,0.35)', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' as const };
const NUT = { fill: 'rgba(170,110,50,0.45)', stroke: 'currentColor', strokeWidth: 1.6 };

/** A closed outline around (cx, cy) whose radius wobbles: scalloped leaf edges and star shapes. */
function wobble(cx: number, cy: number, rx: number, ry: number, lobes: number, depth: number, sharp = false) {
  const pts: string[] = [];
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const w = sharp ? 1 - depth * Math.abs(Math.sin((t * lobes) / 2)) : 1 + depth * Math.cos(t * lobes);
    pts.push(`${(cx + rx * w * Math.sin(t)).toFixed(1)},${(cy - ry * w * Math.cos(t)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

const PICS: Record<Pic, ReactNode> = {
  leaf_white_oak: (
    <>
      <path {...LEAF} d="M32 58C28 54 22 55 22 50C15 50 13 44 20 42C12 40 12 33 20 32C13 29 15 22 22 23C19 16 25 12 28 15C28 8 36 8 36 15C39 12 45 16 42 23C49 22 51 29 44 32C52 33 52 40 44 42C51 44 49 50 42 50C42 55 36 54 32 58Z" />
      <path d="M32 63V12" stroke="currentColor" strokeWidth={1.2} />
    </>
  ),
  leaf_red_oak: (
    <>
      <path {...LEAF} d="M32 58L27 51L14 55L21 46L8 42L20 36L7 27L21 27L14 14L27 20L29 6L32 17L35 6L37 20L50 14L43 27L57 27L44 36L56 42L43 46L50 55L37 51Z" />
      <path d="M32 63V12" stroke="currentColor" strokeWidth={1.2} />
      {[[14, 55], [8, 42], [7, 27], [14, 14], [29, 6], [35, 6], [50, 14], [57, 27], [56, 42], [50, 55]].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={1.6} fill="currentColor" />
      ))}
    </>
  ),
  leaf_chestnut_oak: (
    <>
      <path {...LEAF} d={wobble(32, 32, 13, 26, 18, 0.07)} />
      <path d="M32 63V8" stroke="currentColor" strokeWidth={1.2} />
    </>
  ),
  leaf_willow_oak: (
    <>
      <ellipse {...LEAF} cx={24} cy={32} rx={5} ry={24} transform="rotate(-12 24 32)" />
      <path {...LEAF} d="M44 58C44 50 40 44 40 36C38 24 42 18 46 18C52 18 54 26 50 36C48 44 46 50 46 58Z" />
    </>
  ),
  acorn_white: (
    <>
      <ellipse {...NUT} cx={32} cy={38} rx={11} ry={17} />
      <path d="M19 28C19 18 45 18 45 28Z" fill="rgba(140,120,90,0.5)" stroke="currentColor" strokeWidth={1.6} />
      {[[24, 23], [29, 21], [34, 21], [39, 23], [22, 27], [27, 25], [32, 25], [37, 25], [42, 27]].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={1.7} fill="currentColor" />
      ))}
    </>
  ),
  acorn_red: (
    <>
      <ellipse {...NUT} cx={32} cy={40} rx={13} ry={13} />
      <path d="M17 34C17 20 47 20 47 34Z" fill="rgba(140,120,90,0.5)" stroke="currentColor" strokeWidth={1.6} />
      <path d="M21 29H43M19 32H45M24 26H40" stroke="currentColor" strokeWidth={1} />
    </>
  ),
  leaf_hickory: (
    <>
      <path d="M32 63V10" stroke="currentColor" strokeWidth={1.4} />
      <ellipse {...LEAF} cx={32} cy={14} rx={6} ry={11} />
      <ellipse {...LEAF} cx={22} cy={28} rx={5} ry={10} transform="rotate(-50 22 28)" />
      <ellipse {...LEAF} cx={42} cy={28} rx={5} ry={10} transform="rotate(50 42 28)" />
      <ellipse {...LEAF} cx={22} cy={44} rx={4.5} ry={9} transform="rotate(-60 22 44)" />
      <ellipse {...LEAF} cx={42} cy={44} rx={4.5} ry={9} transform="rotate(60 42 44)" />
    </>
  ),
  leaf_poplar: (
    <>
      <path {...LEAF} d="M32 52C20 52 10 44 12 32L16 22C20 22 24 20 26 16L28 22H36L38 16C40 20 44 22 48 22L52 32C54 44 44 52 32 52Z" />
      <path d="M32 63V22M32 40L20 30M32 40L44 30" stroke="currentColor" strokeWidth={1.1} />
    </>
  ),
  leaf_beech: (
    <>
      <path {...LEAF} d={wobble(32, 32, 14, 24, 22, 0.04, true)} />
      <path d="M32 60V8" stroke="currentColor" strokeWidth={1.2} />
      {[14, 20, 26, 32, 38, 44].map((y) => (
        <path key={y} d={`M32 ${y + 6}L${20} ${y}M32 ${y + 6}L44 ${y}`} stroke="currentColor" strokeWidth={0.9} />
      ))}
    </>
  ),
  leaf_sweetgum: (
    <>
      <path {...LEAF} d={wobble(32, 30, 24, 24, 5, 0.65, true)} />
      <path d="M32 62V30" stroke="currentColor" strokeWidth={1.2} />
    </>
  ),
  pine_bundle: (
    <>
      <path d="M32 60V50M32 50L14 8M32 50L32 6M32 50L50 8" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
      <rect x={29} y={48} width={6} height={6} rx={1} fill="rgba(170,110,50,0.6)" stroke="currentColor" />
    </>
  ),
  bark_persimmon: (
    <>
      <rect x={10} y={6} width={44} height={52} rx={3} fill="rgba(90,80,70,0.4)" stroke="currentColor" strokeWidth={1.4} />
      {[6, 18, 30, 42].map((y, r) =>
        [10, 21, 32, 43].map((x) => <rect key={`${x},${y}`} x={x + (r % 2 ? 5 : 1)} y={y + 1.5} width={9} height={9} rx={1} fill="rgba(60,50,40,0.6)" stroke="currentColor" strokeWidth={0.8} />),
      )}
      <circle cx={52} cy={54} r={7} fill="rgba(240,140,40,0.85)" stroke="currentColor" />
    </>
  ),
  track_deer: (
    <>
      <path d="M30 56C22 56 20 44 22 32C23 22 27 12 30 10C31 22 31 40 30 56Z" fill="currentColor" opacity={0.75} />
      <path d="M34 56C42 56 44 44 42 32C41 22 37 12 34 10C33 22 33 40 34 56Z" fill="currentColor" opacity={0.75} />
    </>
  ),
  track_turkey: (
    <path d="M32 46L32 8M32 46L12 18M32 46L52 18M32 46L32 60" stroke="currentColor" strokeWidth={4} strokeLinecap="round" />
  ),
  drop_j: (
    <path d="M38 10V40C38 52 26 54 24 44" fill="none" stroke="rgba(120,100,70,1)" strokeWidth={7} strokeLinecap="round" />
  ),
  drop_round: (
    <>
      <path d="M32 34m-14 0a14 14 0 1 0 28 0a14 14 0 1 0 -28 0M32 34m-7 0a7 7 0 1 1 14 0" fill="rgba(120,100,70,0.8)" stroke="currentColor" strokeWidth={1.2} />
      <circle cx={34} cy={30} r={4} fill="#fff" />
    </>
  ),
  drop_deer: (
    <>
      {[[22, 30], [32, 26], [42, 30], [26, 40], [36, 38], [30, 48], [42, 44], [20, 46]].map(([x, y]) => (
        <ellipse key={`${x},${y}`} cx={x} cy={y} rx={4} ry={5.5} fill="rgba(70,50,30,0.9)" stroke="currentColor" strokeWidth={0.8} />
      ))}
    </>
  ),
};

export function GuidePic({ pic, size = 64 }: { pic: Pic; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="guide-pic">
      {PICS[pic]}
    </svg>
  );
}

export function FieldGuide({
  species,
  group,
  onLog,
  onClose,
}: {
  species: Species;
  group?: ScoutGroup;
  onLog: (kind: MarkKind, detail: string | null) => void;
  onClose: () => void;
}) {
  const [all, setAll] = useState(!group);
  const [key, setKey] = useState<FieldKey | null>(null);
  const [path, setPath] = useState<string[]>([]);
  const [result, setResult] = useState<KeyResult | null>(null);
  const list = keysFor(species, all ? undefined : group);
  const step = key ? key.steps[path[path.length - 1]] : null;

  const open = (k: FieldKey) => {
    setKey(k);
    setPath([k.start]);
    setResult(null);
  };
  const back = () => {
    if (result) return setResult(null);
    if (path.length > 1) return setPath(path.slice(0, -1));
    setKey(null);
  };
  const log = (kind: MarkKind, detail?: string) => {
    onLog(kind, detail ?? null);
    onClose();
  };

  // On the page itself, so it covers the sticky header and tabs.
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card field-guide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Field guide">
        <div className="modal-head">
          <h2 style={{ margin: 0 }}>{key ? key.title : 'Not sure what it is?'}</h2>
          <button className="btn ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {!key && (
          <>
            <p className="small muted">Answer a question or two by what you see, then log it right where you stand.</p>
            {list.map((k) => (
              <button key={k.id} className="guide-key" onClick={() => open(k)}>
                <span>{k.title}</span>
                <span className="muted small">{GROUP_LABEL[k.group]} ›</span>
              </button>
            ))}
            {!all && FIELD_KEYS.some((k) => k.species.includes(species) && k.group !== group) && (
              <button className="btn ghost small" onClick={() => setAll(true)}>
                Show all guides
              </button>
            )}
          </>
        )}

        {key && step && !result && (
          <>
            <p className="guide-q">{step.q}</p>
            {step.tip && <p className="small muted">{step.tip}</p>}
            {step.options.map((o) => (
              <button
                key={o.label}
                className="guide-opt"
                onClick={() => (typeof o.next === 'string' ? setPath([...path, o.next]) : setResult(o.next))}
              >
                {o.pic && <GuidePic pic={o.pic} size={56} />}
                <span>
                  {o.label}
                  {o.hint && <span className="small muted"> {o.hint}</span>}
                </span>
              </button>
            ))}
          </>
        )}

        {result && (
          <div className="guide-result">
            <h3 style={{ marginTop: 6 }}>{result.name}</h3>
            <p>{result.why}</p>
            {result.kind ? (
              <button className="btn primary" onClick={() => log(result.kind!, result.detail)}>
                {MARK_INFO[result.kind].icon} Log {MARK_INFO[result.kind].label.toLowerCase()}
                {result.detail ? ` (${result.detail.toLowerCase()})` : ''} here
              </button>
            ) : (
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button className="btn primary" onClick={() => log('acorns_white', result.detail)}>
                  🌰 Log white oak here
                </button>
                <button className="btn primary" onClick={() => log('acorns_red', result.detail)}>
                  🌰 Log red oak here
                </button>
              </div>
            )}
          </div>
        )}

        {key && (
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn ghost small" onClick={back}>
              ‹ Back
            </button>
            <button className="btn ghost small" onClick={() => setKey(null)}>
              All guides
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
