import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildLegacyCsvs, buildLegacyImport, parseCsv, type Player } from './index.js';

// The legacy CSVs are local fixtures (not committed); the suite is skipped when they are absent, e.g. in CI.
const DOCS = new URL('../../../docs/', import.meta.url);
const fixture = (name: string) => new URL(`DFFL_2026_06_13_Mainz_Baden_Duisburg - ${name}.csv`, DOCS);
const hasFixtures = ['offense', 'defense', 'comments'].every((name) => existsSync(fixture(name)));
const read = (name: string) => readFileSync(fixture(name), 'utf8');

/** Raw records (header included), keeping blank header columns. */
function records(src: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); out.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); out.push(row); }
  return out;
}

/** Cell differences between two tables, as "row/column: legacy -> export". */
function cellDiffs(legacy: string[][], out: string[][]): string[] {
  const found: string[] = [];
  for (let r = 0; r < Math.max(legacy.length, out.length); r++) {
    const la = legacy[r] ?? [];
    const lb = out[r] ?? [];
    for (let c = 0; c < Math.max(la.length, lb.length); c++) {
      if ((la[c] ?? '') !== (lb[c] ?? '')) found.push(`${r}/${c + 1}: "${la[c] ?? ''}" -> "${lb[c] ?? ''}"`);
    }
  }
  return found;
}

/** Players from the legacy "<number> <name>" references. Flag pullers are numbers only. */
function playersFromLegacy(offense: string, defense: string): Player[] {
  const byNumber = new Map<string, string>();
  const add = (ref: string | undefined) => {
    if (!ref || ref === 'default') return;
    const m = ref.match(/^(\S+)\s+(.+)$/);
    if (m) byNumber.set(m[1]!, m[2]!.trim());
  };
  for (const r of parseCsv(offense)) { add(r.player); add(r['current-qb']); }
  for (const r of parseCsv(defense)) { add(r.player); add(r['current-blitzer']?.split(',')[0]); }
  return [...byNumber.entries()].map(([number, name]) => ({ id: `p-${number}`, number, name, active: true, updated_at: 0 }));
}

describe.skipIf(!hasFixtures)('legacy export round trip (legacy CSV -> import -> export)', () => {
  let offense: string;
  let defense: string;
  let comments: string;
  let players: Player[];
  let report: ReturnType<typeof buildLegacyImport>['report'];
  let bundle: ReturnType<typeof buildLegacyImport>['bundle'];
  let exported: ReturnType<typeof buildLegacyCsvs>;

  beforeAll(() => {
    offense = read('offense');
    defense = read('defense');
    comments = read('comments');
    players = playersFromLegacy(offense, defense);
    ({ report, bundle } = buildLegacyImport({
      offense: parseCsv(offense), defense: parseCsv(defense), comments: parseCsv(comments),
      players, existingTeams: [], newToken: () => 'tok', now: 0
    }));
    exported = buildLegacyCsvs({ games: bundle.games, events: bundle.events, players, teams: bundle.teams });
  });

  it('imports all legacy rows without unresolved references', () => {
    expect(report.canImport).toBe(true);
    expect(exported.counts).toEqual({ offense: 128, defense: 140, comments: 11 });
  });

  it('keeps the legacy row layout: header, row count, column count', () => {
    const o = records(exported.offense);
    const d = records(exported.defense);
    expect(o.length).toBe(129);
    expect(d.length).toBe(141);
    expect(o[0]).toEqual(records(offense)[0]);
    expect(d[0]).toEqual(records(defense)[0]);
    expect(o.every((r) => r.length === 19)).toBe(true);
    expect(d.every((r) => r.length === 20)).toBe(true);
  });

  it('matches the legacy offense table except for air yards on an incomplete pass', () => {
    // The app discards air yards for incomplete passes; the legacy file kept them on one row.
    const diffs = cellDiffs(records(offense), records(exported.offense));
    expect(diffs).toEqual(['23/6: "5" -> "0"']);
  });

  it('matches the legacy defense table except for values the app does not store', () => {
    const diffs = cellDiffs(records(defense), records(exported.defense));
    // Blitzer 3T is not in the lineup and is dropped by the app (3 rows); defense run plays with a player (2);
    // target and incomplete reasons the app does not keep on these rows (3); helper column 17 is empty in the
    // legacy file from row 119 on, the formula range ended (22).
    expect(diffs).toHaveLength(30);
  });

  it('leaves archived games out of the export, with their plays', () => {
    const mainz = bundle.games.find((g) => bundle.teams.find((t) => t.id === g.opponent_team_id)?.name === 'Mainz Legionaries')!;
    const out = buildLegacyCsvs({
      games: bundle.games.map((g) => (g.id === mainz.id ? { ...g, archived: true } : g)),
      events: bundle.events, players, teams: bundle.teams
    });
    expect(out.counts).toEqual({ offense: 128 - 40, defense: 140 - 54, comments: 11 });
    expect(out.offense).not.toContain('Mainz Legionaries');
    expect(out.defense).not.toContain('Mainz Legionaries');
    expect(out.comments).toContain('Foulnaufgehoben');
  });

  it('matches all legacy comments (the 1 "default" placeholder row is not a comment)', () => {
    const legacy = records(comments).filter((r, i) => i === 0 || r[0] !== 'default');
    expect(cellDiffs(legacy, records(exported.comments))).toEqual([]);
  });
});
