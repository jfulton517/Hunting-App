import type { Deer } from './data/types';

/** How a deer came off the list. */
export type RetireKind = 'mine' | 'other' | 'gone' | 'untarget';

const NOTE = /^(Harvested|Taken|Not seen)[^\n]*\n?/;

/** "Dec 6, 2026" from a yyyy-mm-dd date input. */
function dayLabel(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Takes a deer off the target list, or marks him harvested or gone. The status
 * note goes on the first line of the description, so no new database columns
 * are needed and it shows wherever the description does.
 */
export function retireDeer(deer: Deer, kind: RetireKind, opts: { who?: string; date: string }): Deer {
  if (kind === 'untarget') return { ...deer, is_target: false };
  const rest = deer.description.replace(NOTE, '');
  const when = dayLabel(opts.date);
  const who = opts.who?.trim();
  const note =
    kind === 'mine' ? `Harvested ${when}.` : kind === 'other' ? `Taken by ${who || 'another hunter'} ${when}.` : `Not seen since ${when}.`;
  return { ...deer, is_target: false, status: kind === 'gone' ? 'gone' : 'harvested', description: rest ? `${note}\n${rest}` : note };
}

/** Puts a deer back on the active list (e.g. marked by mistake). */
export function reactivateDeer(deer: Deer): Deer {
  return { ...deer, status: 'active', description: deer.description.replace(NOTE, '') };
}

/** The status note, if the deer has one. */
export function retireNote(deer: Deer): string | null {
  if (deer.status === 'active') return null;
  const m = deer.description.match(NOTE);
  return m ? m[0].trim() : deer.status === 'harvested' ? 'Harvested.' : 'Not seen anymore.';
}

/** The description without the status note. */
export function plainDescription(deer: Deer): string {
  return deer.description.replace(NOTE, '');
}
