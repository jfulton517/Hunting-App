// Fire a harvest celebration from anywhere (coach, hunt log, shot tracker).
export interface HarvestEvent {
  species: 'deer' | 'turkey';
  label?: string;
}

const EVENT = 'huntcoach:harvest';

export function celebrateHarvest(e: HarvestEvent): void {
  window.dispatchEvent(new CustomEvent<HarvestEvent>(EVENT, { detail: e }));
}

export function onHarvest(fn: (e: HarvestEvent) => void): () => void {
  const h = (ev: Event) => fn((ev as CustomEvent<HarvestEvent>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
