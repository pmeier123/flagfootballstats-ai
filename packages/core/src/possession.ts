import type { EffectivePlay, PlayData, Unit } from './types.js';
import { extraPointStateOfPlay } from './xp.js';

export type PossessionReason =
  /** Nothing recorded yet: offense starts. */
  | 'start'
  /** TD recorded: the extra point is recorded next, in the scoring unit. */
  | 'td'
  /** Pick 6: the extra point is already expected in the other unit. */
  | 'pick6'
  /** Extra point recorded: the other team gets the ball. */
  | 'xp_done'
  /** Extra point needs a retry: same unit again. */
  | 'xp_retry'
  /** Interception without pick 6. */
  | 'interception'
  /** Turnover on downs. */
  | 'tod'
  /** Nothing changes possession. */
  | 'continue';

export interface NextUnit {
  unit: Unit;
  reason: PossessionReason;
}

const other = (u: Unit): Unit => (u === 'offense' ? 'defense' : 'offense');

function isInterception(d: PlayData): boolean {
  return d.pass_result === 'interception' || d.target_result === 'interception';
}

/**
 * Unit that records the next play, derived from the log (so it survives reloads and device changes).
 * - TD / pick 6 -> extra point in the scoring unit (pick 6: already the other unit)
 * - extra point done -> other unit; retry -> same unit
 * - interception or turnover on downs -> other unit
 */
export function nextUnit(plays: readonly EffectivePlay[]): NextUnit {
  const last = plays[plays.length - 1]?.data;
  if (!last) return { unit: 'offense', reason: 'start' };

  if (last.xp_result === 'xp_retry') return { unit: last.unit, reason: 'xp_retry' };

  const xp = extraPointStateOfPlay(last);
  if (xp.active && xp.expectedUnit) {
    return { unit: xp.expectedUnit, reason: last.result === 'pick_6' ? 'pick6' : 'td' };
  }

  if (last.xp_result) return { unit: other(last.unit), reason: 'xp_done' };
  if (isInterception(last)) return { unit: other(last.unit), reason: 'interception' };
  if (last.result === 'tod') return { unit: other(last.unit), reason: 'tod' };
  return { unit: last.unit, reason: 'continue' };
}
