import { parseCsv, type CsvRow } from './csv.js';
import type { GameDayPlayer, Player, RolePrios, RosterEntry } from './types.js';

export type PrioKey = 'offense' | 'defense' | 'qb' | 'blitz';
export const ROLE_KEYS = ['offense_prio', 'defense_prio', 'qb_prio', 'blitz_prio'] as const satisfies readonly (keyof RolePrios)[];
/** A player who is not intended for a role. */
export const NOT_INTENDED = 9;
/** Soft guideline for the game day roster. Exceeding it is a warning, never a rejection. */
export const ROSTER_GUIDELINE = 15;

export function defaultPrios(): RolePrios {
  return { offense_prio: NOT_INTENDED, defense_prio: NOT_INTENDED, qb_prio: NOT_INTENDED, blitz_prio: NOT_INTENDED };
}

/** Master data: number must be present and unique among active players, name must be present. */
export function validatePlayer(p: Pick<Player, 'id' | 'number' | 'name' | 'active'>, others: readonly Player[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!p.number.trim()) errors.number = 'Nummer fehlt';
  if (!p.name.trim()) errors.name = 'Name fehlt';
  if (p.active && p.number.trim()) {
    const clash = others.find((o) => o.id !== p.id && o.active && o.number.trim() === p.number.trim());
    if (clash) errors.number = `Nummer ${p.number.trim()} ist bereits vergeben an ${clash.name}`;
  }
  return errors;
}

/** Role priorities of one game day: each value an integer from 1 to 9. Counts per role are not restricted. */
export function validateRolePrios(p: Partial<RolePrios>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const k of ROLE_KEYS) {
    const v = p[k];
    if (v !== undefined && (!Number.isInteger(v) || v < 1 || v > 9)) errors[k] = 'Priorität muss zwischen 1 und 9 liegen';
  }
  return errors;
}

/** Guideline check for the number of present players. Returns a warning text or null. */
export function rosterWarning(presentCount: number): string | null {
  return presentCount > ROSTER_GUIDELINE ? `${presentCount} Spieler im Kader – der Richtwert liegt bei ${ROSTER_GUIDELINE}.` : null;
}

function compareNumber(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, 'de', { numeric: true });
}

/** Sorted for a selection list: ascending priority (when a unit is given), then jersey number. */
export function sortPlayers<T extends { id: string; number: string } & Partial<RolePrios>>(players: readonly T[], by?: PrioKey): T[] {
  const key = by ? (`${by}_prio` as const) : undefined;
  return [...players].sort((a, b) => (key ? (a[key] ?? NOT_INTENDED) - (b[key] ?? NOT_INTENDED) : 0) || compareNumber(a.number, b.number));
}

/** Combines master players with one game day's roster. Players without an entry are not present and carry 9 everywhere. */
export function mergeGameDay(players: readonly Player[], entries: readonly RosterEntry[]): GameDayPlayer[] {
  const byPlayer = new Map(entries.map((e) => [e.player_id, e]));
  return players.map((p) => {
    const e = byPlayer.get(p.id);
    return {
      ...p,
      present: e?.present ?? false,
      offense_prio: e?.offense_prio ?? NOT_INTENDED,
      defense_prio: e?.defense_prio ?? NOT_INTENDED,
      qb_prio: e?.qb_prio ?? NOT_INTENDED,
      blitz_prio: e?.blitz_prio ?? NOT_INTENDED
    };
  });
}

const MASTER_ALIASES: Record<string, string> = { nr: 'number', nummer: 'number', number: 'number', name: 'name' };

export interface PlayerCsvResult {
  valid: { number: string; name: string }[];
  invalid: { row: number; reason: string }[];
}

function normalizeRows(text: string, aliases: Record<string, string>): CsvRow[] {
  return parseCsv(text).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [aliases[k.trim().toLowerCase()] ?? k, v])));
}

/** Parses master player CSV (number, name). Nothing is stored here; existing active numbers are rejected. */
export function parsePlayersCsv(text: string, existing: readonly Player[]): PlayerCsvResult {
  const rows = normalizeRows(text, MASTER_ALIASES);
  const valid: PlayerCsvResult['valid'] = [];
  const invalid: PlayerCsvResult['invalid'] = [];
  const seen = new Set<string>();
  const activeNumbers = new Map(existing.filter((p) => p.active).map((p) => [p.number.trim(), p.name]));
  rows.forEach((r, i) => {
    const row = i + 1;
    const number = (r.number ?? '').trim();
    const name = (r.name ?? '').trim();
    if (!name) return void invalid.push({ row, reason: 'Name fehlt' });
    if (!number) return void invalid.push({ row, reason: 'Nummer fehlt' });
    if (seen.has(number)) return void invalid.push({ row, reason: `Nummer ${number} kommt in der Datei mehrfach vor` });
    if (activeNumbers.has(number)) return void invalid.push({ row, reason: `Nummer ${number} ist bereits vergeben an ${activeNumbers.get(number)}` });
    seen.add(number);
    valid.push({ number, name });
  });
  return { valid, invalid };
}

export const GAME_DAY_CSV_HEADER = ['number', 'name', 'present', 'offense_order', 'defense_order', 'qb_order', 'blitz_order'] as const;

const GAME_DAY_ALIASES: Record<string, string> = {
  ...MASTER_ALIASES,
  present: 'present', anwesend: 'present',
  offense_order: 'offense_prio', defense_order: 'defense_prio', qb_order: 'qb_prio', blitz_order: 'blitz_prio',
  offense_prio: 'offense_prio', defense_prio: 'defense_prio', qb_prio: 'qb_prio', blitz_prio: 'blitz_prio'
};

const TRUE_WORDS = new Set(['1', 'ja', 'j', 'yes', 'y', 'x', 'true', 'anwesend']);

export interface GameDayCsvRow extends RolePrios { player_id: string; present: boolean }
export interface GameDayCsvResult {
  valid: GameDayCsvRow[];
  invalid: { row: number; reason: string }[];
}

/**
 * Parses a game day roster CSV. Players are matched by jersey number against master data.
 * A missing present column counts every listed player as present. An empty priority means 9.
 * Nothing is stored here.
 */
export function parseGameDayCsv(text: string, players: readonly Player[]): GameDayCsvResult {
  const rows = normalizeRows(text, GAME_DAY_ALIASES);
  const byNumber = new Map(players.map((p) => [p.number.trim(), p]));
  const valid: GameDayCsvRow[] = [];
  const invalid: GameDayCsvResult['invalid'] = [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const row = i + 1;
    const number = (r.number ?? '').trim();
    if (!number) return void invalid.push({ row, reason: 'Nummer fehlt' });
    const player = byNumber.get(number);
    if (!player) return void invalid.push({ row, reason: `Nummer ${number} ist nicht in den Stammdaten` });
    if (seen.has(player.id)) return void invalid.push({ row, reason: `Nummer ${number} kommt in der Datei mehrfach vor` });
    const presentRaw = r.present?.trim().toLowerCase();
    const present = r.present === undefined ? true : TRUE_WORDS.has(presentRaw ?? '');
    const prio = (v: string | undefined): number | undefined => (v === undefined || v.trim() === '' ? NOT_INTENDED : Number.isInteger(Number(v)) ? Number(v) : undefined);
    const prios = {
      offense_prio: prio(r.offense_prio), defense_prio: prio(r.defense_prio), qb_prio: prio(r.qb_prio), blitz_prio: prio(r.blitz_prio)
    };
    if (Object.values(prios).some((v) => v === undefined || v < 1 || v > 9)) {
      return void invalid.push({ row, reason: 'Priorität muss eine Zahl von 1 bis 9 sein' });
    }
    seen.add(player.id);
    valid.push({ player_id: player.id, present, ...(prios as RolePrios) });
  });
  return { valid, invalid };
}

/** Rows for the game day CSV export: every master player, in jersey order. */
export function gameDayCsvRows(players: readonly GameDayPlayer[]): (string | number | boolean)[][] {
  return sortPlayers(players).map((p) => [p.number, p.name, p.present ? 1 : 0, p.offense_prio, p.defense_prio, p.qb_prio, p.blitz_prio]);
}
