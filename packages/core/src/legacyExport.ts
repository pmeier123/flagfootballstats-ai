import { effectiveComments, effectivePlays } from './effective.js';
import type {
  Foul, Game, GameEvent, Occasion, Player, PlayData, PlayResult, PlayType, Team, XpResult
} from './types.js';

/**
 * Export in the exact layout of the legacy Budibase tables (offense, defense, comments), so the files can be
 * uploaded to Google Sheets and the existing pivot tables and Looker Studio reports keep working.
 * Conventions copied from the legacy files: CRLF line endings, no BOM, no trailing newline, "default" for every
 * empty text field, "0" for every empty number, numbers as "<number> <name>" and the timestamp as Berlin
 * wall-clock time with minute precision.
 */

export const LEGACY_OFFENSE_HEADER = [
  'eventtype', 'player', 'current-qb', 'pass-result', 'incomplete-reason', 'air-yards', 'yards-after-catch',
  'yards-run', 'tackles-broken', 'result', 'sack-yards-lost', 'foul', 'opponent', 'foul-yards', 'timestamp',
  'occasion', 'typist', 'line-up', 'count'
];
/** The last four columns have no header in the legacy file; they hold the split flag-pull-attempter numbers. */
export const LEGACY_DEFENSE_HEADER = [
  'eventtype', 'player', 'current-blitzer', 'target-result', 'incomplete-reason', 'flag-pull-attempter',
  'flag-puller', 'foul', 'foul-yards', 'result', 'occasion', 'typist', 'opponent', 'line-up', 'timestamp',
  'count', '', '', '', ''
];
export const LEGACY_COMMENT_HEADER = ['comment', 'timestamp', 'applyed'];

const EVENT_TYPE: Record<PlayType, string> = {
  pass: 'Pass', run: 'Run', sack: 'Sack', throwaway: 'Throwaway', dead_snap: 'Dead snap',
  foul_committed: 'Foul committed', foul_drawn: 'Foul drawn', target: 'Target'
};
const PASS_RESULT: Record<string, string> = { catch: 'Catch', incomplete: 'Incomplete', interception: 'Interception' };
const TARGET_RESULT: Record<string, string> = {
  catch_allowed: 'Catch allowed', incomplete: 'Incomplete', interception: 'Interception'
};
const REASON: Record<string, string> = {
  fifty_fifty: '50/50-ball', drop: 'Drop', uncatchable: 'Uncatchable', batted: 'Batted / deflected'
};
const RESULT: Record<PlayResult, string> = {
  td: 'Touchdown', first_down: 'First down', tod: 'ToD', pick_6: 'pick-6', safety: 'Safety'
};
const XP: Record<XpResult, string> = {
  '1xp_made': '1XP made', '1xp_missed': '1XP missed', '2xp_made': '2XP made', '2xp_missed': '2XP missed',
  '1xp_allowed': '1XP allowed', '1xp_prevented': '1XP prevented', '2xp_allowed': '2XP allowed',
  '2xp_prevented': '2XP prevented', xp_retry: 'XP retry'
};
const FOUL: Record<Foul, string> = {
  illegal_contact: 'Illegaler Kontakt', screening_bb: 'Abschirmen / BB', false_start: 'False Start',
  flag_guarding_jumping: 'Flag guarding / jumping', flag_guarding: 'Flag guarding',
  unsporting: 'Unsportliches Verhalten', illegal_blitz: 'Illegaler Blitz', other: 'Sonstiges'
};
const OCCASION: Record<Occasion, string> = {
  dffl_game: 'dffl-game', group_stage: 'group-stage', semifinal: 'semifinal', final: 'final', other: 'other'
};

const berlin = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
});

/** Epoch milliseconds to the legacy "dd.MM.yyyy, HH:mm" (Europe/Berlin wall clock). */
export function formatLegacyTimestamp(ms: number): string {
  const p = Object.fromEntries(berlin.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.day}.${p.month}.${p.year}, ${p.hour}:${p.minute}`;
}

/** Quotes a field the way the legacy files do: only when it contains a comma, a quote or a line break. */
function cell(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows joined with CRLF, no trailing line break (as in the legacy files). */
function csvText(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

const text = (v: string | undefined | null): string => (v === undefined || v === null || v === '' ? 'default' : v);

export interface LegacyExportInput {
  games: readonly Game[];
  events: readonly GameEvent[];
  players: readonly Player[];
  teams: readonly Team[];
}

export interface LegacyCsvs {
  offense: string;
  defense: string;
  comments: string;
  counts: { offense: number; defense: number; comments: number };
}

export function buildLegacyCsvs(input: LegacyExportInput): LegacyCsvs {
  const gameById = new Map(input.games.map((g) => [g.id, g]));
  const teamById = new Map(input.teams.map((t) => [t.id, t]));
  const playerById = new Map(input.players.map((p) => [p.id, p]));
  const numberOf = (id: string) => playerById.get(id)?.number ?? id;
  const nameOf = (id: string | undefined): string => {
    if (!id) return 'default';
    const p = playerById.get(id);
    return p ? `${p.number} ${p.name}` : id;
  };
  const numbers = (ids: readonly string[] | undefined): string => (ids ?? []).map(numberOf).join(',');
  const gameOf = (gameId: string) => {
    const g = gameById.get(gameId);
    const opponent = g ? teamById.get(g.opponent_team_id)?.name ?? 'default' : 'default';
    return { opponent, occasion: g ? OCCASION[g.occasion] : 'default' };
  };

  // Archived games are left out entirely, with their plays and comments.
  const live = new Set(input.games.filter((g) => !g.archived).map((g) => g.id));
  const events = input.events.filter((e) => live.has(e.game_id));

  const plays = effectivePlays(events).sort((a, b) => a.client_ts - b.client_ts);
  const offense: (string | number)[][] = [];
  const defense: (string | number)[][] = [];
  for (const p of plays) {
    const d: PlayData = p.data;
    const { opponent, occasion } = gameOf(p.game_id);
    const timestamp = formatLegacyTimestamp(p.client_ts);
    const typist = text(p.author_label);
    // Legacy convention: an interception is also written into the result column, unless the result column
    // already holds something else (e.g. "1XP missed" or "pick-6").
    const interception = (d.unit === 'offense' ? d.pass_result : d.target_result) === 'interception';
    const result = d.result ? RESULT[d.result] : d.xp_result ? XP[d.xp_result] : interception ? 'Interception' : undefined;
    if (d.unit === 'offense') {
      offense.push([
        EVENT_TYPE[d.type], nameOf(d.player_id), nameOf(d.qb_id),
        text(d.pass_result ? PASS_RESULT[d.pass_result] : undefined),
        text(d.incomplete_reason ? REASON[d.incomplete_reason] : undefined),
        d.air_yards ?? 0, d.yards_after_catch ?? 0, d.yards_run ?? 0, d.flag_pulls_missed ?? 0,
        text(result), d.yards_lost ?? 0, text(d.foul ? FOUL[d.foul] : undefined), opponent, d.foul_yards ?? 0,
        timestamp, occasion, typist, numbers(d.lineup), 1
      ]);
    } else {
      const attempters = (d.failed_puller_ids ?? []).map(numberOf);
      const blitzers = (d.blitzer_ids ?? []).map((id) => nameOf(id)).join(',');
      defense.push([
        EVENT_TYPE[d.type], nameOf(d.player_id), text(blitzers),
        text(d.target_result ? TARGET_RESULT[d.target_result] : undefined),
        text(d.incomplete_reason ? REASON[d.incomplete_reason] : undefined),
        text(attempters.join(',')),
        d.flag_puller_id ? numberOf(d.flag_puller_id) : 'default',
        text(d.foul ? FOUL[d.foul] : undefined), d.foul_yards ?? 0, text(result), occasion, typist, opponent,
        numbers(d.lineup), timestamp, 1,
        attempters[0] ?? 'default', attempters[1] ?? '', attempters[2] ?? '', attempters[3] ?? ''
      ]);
    }
  }

  const comments = effectiveComments(events)
    .sort((a, b) => a.client_ts - b.client_ts)
    .map((c) => [c.text, formatLegacyTimestamp(c.client_ts), 'x']);

  return {
    offense: csvText(LEGACY_OFFENSE_HEADER, offense),
    defense: csvText(LEGACY_DEFENSE_HEADER, defense),
    comments: csvText(LEGACY_COMMENT_HEADER, comments),
    counts: { offense: offense.length, defense: defense.length, comments: comments.length }
  };
}
