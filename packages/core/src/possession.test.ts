import { describe, expect, it } from 'vitest';
import { effectivePlays, nextUnit, type GameEvent, type PlayData } from './index.js';

let n = 0;
const L5 = ['p1', 'p2', 'p3', 'p4', 'p5'];
function play(over: Partial<PlayData>): GameEvent {
  n += 1;
  return {
    id: `e${n}`, game_id: 'g', client_ts: n * 1000, author_id: 'u', kind: 'play',
    data: { unit: 'offense', type: 'pass', lineup: L5, qb_id: 'p1', ...over } as PlayData
  };
}
const next = (events: GameEvent[]) => nextUnit(effectivePlays(events));

describe('nextUnit', () => {
  it('starts on offense', () => {
    expect(next([])).toEqual({ unit: 'offense', reason: 'start' });
  });

  it('keeps the unit for normal plays', () => {
    expect(next([play({ type: 'run', yards_run: 5 })])).toEqual({ unit: 'offense', reason: 'continue' });
  });

  it('own TD: extra point stays on offense, then switches to defense after the XP', () => {
    const td = play({ type: 'run', yards_run: 10, result: 'td' });
    expect(next([td])).toEqual({ unit: 'offense', reason: 'td' });
    const xp = play({ type: 'pass', pass_result: 'catch', xp_result: '1xp_made' });
    expect(next([td, xp])).toEqual({ unit: 'defense', reason: 'xp_done' });
  });

  it('opponent TD on defense: extra point stays on defense, then offense', () => {
    const td = play({ unit: 'defense', type: 'run', result: 'td' });
    expect(next([td])).toEqual({ unit: 'defense', reason: 'td' });
    const xp = play({ unit: 'defense', type: 'target', target_result: 'catch_allowed', xp_result: '1xp_allowed' });
    expect(next([td, xp])).toEqual({ unit: 'offense', reason: 'xp_done' });
  });

  it('XP retry keeps the unit', () => {
    const td = play({ type: 'run', result: 'td' });
    const retry = play({ type: 'pass', pass_result: 'incomplete', incomplete_reason: 'drop', xp_result: 'xp_retry' });
    expect(next([td, retry])).toEqual({ unit: 'offense', reason: 'xp_retry' });
  });

  it('interception switches the unit', () => {
    expect(next([play({ type: 'pass', pass_result: 'interception' })])).toEqual({ unit: 'defense', reason: 'interception' });
    expect(next([play({ unit: 'defense', type: 'target', target_result: 'interception' })])).toEqual({ unit: 'offense', reason: 'interception' });
  });

  it('pick 6 switches directly and expects the extra point in the other unit', () => {
    const p6 = play({ type: 'pass', pass_result: 'interception', result: 'pick_6' });
    expect(next([p6])).toEqual({ unit: 'defense', reason: 'pick6' });
    const xp = play({ unit: 'defense', type: 'target', target_result: 'catch_allowed', xp_result: '1xp_allowed' });
    expect(next([p6, xp])).toEqual({ unit: 'offense', reason: 'xp_done' });
  });

  it('own defensive pick 6: extra point in offense, then defense', () => {
    const p6 = play({ unit: 'defense', type: 'target', target_result: 'interception', result: 'pick_6' });
    expect(next([p6])).toEqual({ unit: 'offense', reason: 'pick6' });
  });

  it('turnover on downs switches the unit', () => {
    expect(next([play({ type: 'throwaway', result: 'tod' })])).toEqual({ unit: 'defense', reason: 'tod' });
    expect(next([play({ unit: 'defense', type: 'sack', yards_lost: -5, result: 'tod' })])).toEqual({ unit: 'offense', reason: 'tod' });
  });

  it('ignores voided plays', () => {
    const tod = play({ type: 'throwaway', result: 'tod' });
    const voidEv: GameEvent = { id: 'v1', game_id: 'g', client_ts: 99999, author_id: 'u', kind: 'void', voids_id: tod.id };
    expect(next([tod, voidEv])).toEqual({ unit: 'offense', reason: 'start' });
  });
});
