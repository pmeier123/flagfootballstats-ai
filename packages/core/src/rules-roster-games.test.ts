import { describe, expect, it } from 'vitest';
import {
  activeTypist, canRecord, canTransition, finishWarnings, generateToken, gameDayCsvRows, handover, mergeGameDay,
  parseGameDayCsv, parsePlayersCsv, rosterWarning, sortPlayers, validateGame, validatePlayer, validateRolePrios,
  type Game, type Player, type RosterEntry, type TypistAssignment
} from './index.js';

const mk = (id: string, number: string, name: string, over: Partial<Player> = {}): Player => ({
  id, number, name, active: true, updated_at: 0, ...over
});
const entry = (player_id: string, over: Partial<RosterEntry> = {}): RosterEntry => ({
  game_id: 'g', player_id, present: true, offense_prio: 9, defense_prio: 9, qb_prio: 9, blitz_prio: 9, updated_at: 0, ...over
});

describe('roster rules', () => {
  it('validates mandatory master fields', () => {
    expect(validatePlayer(mk('a', '', ''), [])).toMatchObject({ number: expect.any(String), name: expect.any(String) });
    expect(validatePlayer(mk('a', '2V', 'Veronika'), [])).toEqual({});
  });

  it('rejects a duplicate number among active players, allows it for inactive', () => {
    const other = mk('b', '97', 'Yunus Ulrich');
    expect(validatePlayer(mk('a', '97', 'Neu'), [other]).number).toContain('Yunus Ulrich');
    expect(validatePlayer(mk('a', '97', 'Neu', { active: false }), [other])).toEqual({});
    expect(validatePlayer(mk('b', '97', 'Yunus Ulrich'), [other])).toEqual({});
  });

  it('validates role priorities 1 to 9 but puts no limit on how many share a value', () => {
    expect(validateRolePrios({ offense_prio: 0 })).toHaveProperty('offense_prio');
    expect(validateRolePrios({ qb_prio: 10 })).toHaveProperty('qb_prio');
    expect(validateRolePrios({ qb_prio: 1, offense_prio: 1, defense_prio: 1, blitz_prio: 1 })).toEqual({});
  });

  it('merges master data with one game day roster; missing entries are absent with 9', () => {
    const players = [mk('a', '93', 'A'), mk('b', '97', 'B')];
    const merged = mergeGameDay(players, [entry('b', { qb_prio: 1 })]);
    expect(merged.find((p) => p.id === 'a')).toMatchObject({ present: false, qb_prio: 9 });
    expect(merged.find((p) => p.id === 'b')).toMatchObject({ present: true, qb_prio: 1 });
  });

  it('sorts a game day list by role priority then jersey number', () => {
    const ps = mergeGameDay(
      [mk('a', '93', 'A'), mk('b', '97', 'B'), mk('c', '54', 'C'), mk('d', '2V', 'D'), mk('e', '12', 'E')],
      [entry('a'), entry('b', { qb_prio: 2 }), entry('c', { qb_prio: 1 }), entry('d'), entry('e')]
    );
    expect(sortPlayers(ps, 'qb').map((p) => p.id)).toEqual(['c', 'b', 'd', 'e', 'a']);
    expect(sortPlayers(ps).map((p) => p.number)).toEqual(['2V', '12', '54', '93', '97']);
  });

  it('warns above the roster guideline of 15 but never blocks', () => {
    expect(rosterWarning(15)).toBeNull();
    expect(rosterWarning(16)).toContain('16');
  });

  it('master CSV import reports invalid rows and stores nothing', () => {
    const csv = 'number;name\r\n1;Anna\r\n;Ohne Nummer\r\n2;\r\n1;Doppelt\r\n97;Yunus Neu\r\n';
    const r = parsePlayersCsv(csv, [mk('x', '97', 'Yunus Ulrich')]);
    expect(r.valid).toEqual([{ number: '1', name: 'Anna' }]);
    expect(r.invalid.map((i) => i.row)).toEqual([2, 3, 4, 5]);
    expect(r.invalid[3]!.reason).toContain('Yunus Ulrich');
  });

  it('game day CSV: matches by number, defaults empty priorities to 9, reports bad rows', () => {
    const players = [mk('p1', '1', 'Anna'), mk('p2', '2', 'Ben'), mk('p3', '3', 'Carl')];
    const csv = 'number;name;present;offense_order;defense_order;qb_order;blitz_order\r\n1;Anna;ja;2;;1;9\r\n2;Ben;nein;;;;\r\n9;Unbekannt;ja;1;1;1;1\r\n3;Carl;ja;11;1;1;1\r\n1;Anna;ja;1;1;1;1\r\n';
    const r = parseGameDayCsv(csv, players);
    expect(r.valid).toEqual([
      { player_id: 'p1', present: true, offense_prio: 2, defense_prio: 9, qb_prio: 1, blitz_prio: 9 },
      { player_id: 'p2', present: false, offense_prio: 9, defense_prio: 9, qb_prio: 9, blitz_prio: 9 }
    ]);
    expect(r.invalid.map((i) => i.row)).toEqual([3, 4, 5]);
  });

  it('game day CSV export round-trips through import', () => {
    const players = [mk('p1', '1', 'Anna'), mk('p2', '2', 'Ben')];
    const merged = mergeGameDay(players, [entry('p1', { offense_prio: 1 })]);
    const rows = gameDayCsvRows(merged);
    expect(rows[0]).toEqual(['1', 'Anna', 1, 1, 9, 9, 9]);
    expect(rows[1]).toEqual(['2', 'Ben', 0, 9, 9, 9, 9]);
  });
});

const game: Game = { id: 'g', opponent_team_id: 't', date: '2026-09-19', occasion: 'final', venue: null, status: 'live', ticker_token: 'x', updated_at: 0 };
const asg = (user: string, to: number | null = null): TypistAssignment => ({ id: `a-${user}`, game_id: 'g', user_id: user, from_ts: 0, to_ts: to, updated_at: 0 });

describe('game rules', () => {
  it('requires opponent, date and occasion', () => {
    expect(Object.keys(validateGame({})).sort()).toEqual(['date', 'occasion', 'opponent_team_id']);
    expect(validateGame({ opponent_team_id: 't', date: '2026-09-19', occasion: 'final' })).toEqual({});
    expect(validateGame({ opponent_team_id: 't', date: 'morgen', occasion: 'final' })).toHaveProperty('date');
  });

  it('allows only planned>live, live>finished and admin reopen', () => {
    expect(canTransition('planned', 'live', 'admin')).toBe(true);
    expect(canTransition('live', 'finished', 'admin')).toBe(true);
    expect(canTransition('finished', 'live', 'admin')).toBe(true);
    expect(canTransition('planned', 'finished', 'admin')).toBe(false);
    expect(canTransition('finished', 'planned', 'admin')).toBe(false);
    expect(canTransition('planned', 'live', 'typist')).toBe(false);
  });

  it('only the active typist may record in a live game; admins always', () => {
    const a = [asg('u1')];
    expect(canRecord({ game, userId: 'u1', role: 'typist', assignments: a }).ok).toBe(true);
    expect(canRecord({ game, userId: 'u2', role: 'typist', assignments: a }).ok).toBe(false);
    expect(canRecord({ game: { ...game, status: 'finished' }, userId: 'u1', role: 'typist', assignments: a }).reason).toContain('finished');
    expect(canRecord({ game: { ...game, status: 'planned' }, userId: 'u1', role: 'typist', assignments: a }).ok).toBe(false);
    expect(canRecord({ game: { ...game, status: 'finished' }, userId: 'adm', role: 'admin', assignments: [] }).ok).toBe(true);
    expect(canRecord({ game, userId: 'v', role: 'viewer', assignments: a }).ok).toBe(false);
  });

  it('handover ends the previous assignment and starts a new one', () => {
    const rows = handover([asg('u1')], 'g', 'u2', 500, 'n');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ user_id: 'u1', to_ts: 500 });
    expect(rows[1]).toMatchObject({ user_id: 'u2', to_ts: null });
    expect(activeTypist([...rows], 'g')!.user_id).toBe('u2');
    expect(handover([asg('u1')], 'g', 'u1', 500, 'n')).toEqual([]);
  });

  it('finish warnings list open issues', () => {
    expect(finishWarnings([], 2, 1)).toMatchObject({ hasWarnings: true, missingGameEnd: true, playsWithoutResult: 2, unsyncedEvents: 1 });
    expect(finishWarnings([{ id: 'm', game_id: 'g', client_ts: 1, author_id: null, kind: 'marker', marker: 'game_end' }], 0, 0).hasWarnings).toBe(false);
  });

  it('tokens are random and url safe', () => {
    const t = generateToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(generateToken()).not.toBe(t);
  });
});
