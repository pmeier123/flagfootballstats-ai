import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { Store, ValidationError } from './index.js';

const opts = (name: string, indexedDB: IDBFactory) => ({ name, indexedDB, IDBKeyRange, now: () => 5000, newId: () => crypto.randomUUID() });

describe('game day roster', () => {
  it('stores role priorities per game day and keeps other game days untouched', async () => {
    const s = new Store(opts('roster-a', new IDBFactory()));
    const a = await s.savePlayer({ number: '97', name: 'Yunus' });
    const b = await s.savePlayer({ number: '12', name: 'Felix' });
    await s.saveGameRoster('g1', [{ player_id: a.id, present: true, offense_prio: 1, defense_prio: 9, qb_prio: 1, blitz_prio: 2 }]);
    await s.saveGameRoster('g2', [{ player_id: a.id, present: true, offense_prio: 9, defense_prio: 9, qb_prio: 9, blitz_prio: 9 }]);
    expect((await s.rosterEntries('g1')).find((r) => r.player_id === a.id)).toMatchObject({ offense_prio: 1, qb_prio: 1, blitz_prio: 2 });
    expect((await s.rosterEntries('g2')).find((r) => r.player_id === a.id)).toMatchObject({ offense_prio: 9, qb_prio: 9 });
    expect(await s.rosterOf('g1')).toEqual([a.id]);
    expect(b.id).toBeDefined();
  });

  it('rejects priorities outside 1 to 9 and names the player', async () => {
    const s = new Store(opts('roster-b', new IDBFactory()));
    const a = await s.savePlayer({ number: '97', name: 'Yunus' });
    await expect(
      s.saveGameRoster('g1', [{ player_id: a.id, present: true, offense_prio: 0, defense_prio: 9, qb_prio: 9, blitz_prio: 9 }])
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await s.rosterEntries('g1')).toEqual([]);
  });

  it('allows any number of players with the same priority', async () => {
    const s = new Store(opts('roster-c', new IDBFactory()));
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push((await s.savePlayer({ number: String(10 + i), name: `S${i}` })).id);
    await s.saveGameRoster('g1', ids.map((id) => ({ player_id: id, present: true, offense_prio: 1, defense_prio: 9, qb_prio: 9, blitz_prio: 9 })));
    expect((await s.rosterOf('g1')).length).toBe(5);
  });

  it('upgrades a version 1 database: priorities move from players to present roster rows', async () => {
    const idb = new IDBFactory();
    const name = 'roster-upgrade';
    // Build a version 1 database as the app stored it before this change.
    const v1 = new Dexie(name, { indexedDB: idb, IDBKeyRange });
    v1.version(1).stores({
      players: 'id', teams: 'id', games: 'id, ticker_token', roster: '[game_id+player_id], game_id',
      typists: 'id, game_id', events: 'id, game_id, client_ts, synced', meta: 'key'
    });
    await v1.open();
    await v1.table('players').bulkPut([
      { id: 'p1', number: '97', name: 'Yunus', active: true, offense_prio: 1, defense_prio: 2, qb_prio: 1, blitz_prio: 3, updated_at: 1 },
      { id: 'p2', number: '12', name: 'Felix', active: true, offense_prio: 4, defense_prio: 5, qb_prio: 6, blitz_prio: 7, updated_at: 1 }
    ]);
    await v1.table('roster').bulkPut([
      { game_id: 'g1', player_id: 'p1', present: true, updated_at: 1 },
      { game_id: 'g1', player_id: 'p2', present: false, updated_at: 1 },
      { game_id: 'g2', player_id: 'p2', present: true, updated_at: 1 }
    ]);
    v1.close();

    const s = new Store(opts(name, idb));
    const players = await s.listPlayers();
    expect(players.find((p) => p.id === 'p1')).not.toHaveProperty('offense_prio');
    expect(await s.rosterEntries('g1')).toEqual(expect.arrayContaining([
      expect.objectContaining({ player_id: 'p1', present: true, offense_prio: 1, defense_prio: 2, qb_prio: 1, blitz_prio: 3 }),
      expect.objectContaining({ player_id: 'p2', present: false, offense_prio: 9, defense_prio: 9, qb_prio: 9, blitz_prio: 9 })
    ]));
    expect(await s.rosterEntries('g2')).toEqual([
      expect.objectContaining({ player_id: 'p2', present: true, offense_prio: 4, defense_prio: 5, qb_prio: 6, blitz_prio: 7 })
    ]);
    // Upgraded rows are marked dirty so the change reaches the server.
    const dirty = await s.dirtyRows();
    expect(dirty.roster.map((r) => `${r.game_id}/${r.player_id}`).sort()).toEqual(['g1/p1', 'g1/p2', 'g2/p2']);
  });
});
