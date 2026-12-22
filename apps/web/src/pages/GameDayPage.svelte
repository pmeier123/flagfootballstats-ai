<script lang="ts">
  import {
    GAME_DAY_CSV_HEADER, gameDayCsvRows, mergeGameDay, parseGameDayCsv, rosterWarning, sortPlayers, toCsv,
    type GameDayCsvResult, type RolePrios, type RosterEntry, type Game
  } from '@ffs/core';
  import { ValidationError } from '@ffs/data';
  import { app, store, syncNow, teamName } from '../lib/app.svelte';
  import { dateLabel, download } from '../lib/format';
  import { go, href } from '../lib/router.svelte';
  import Dialog from '../components/Dialog.svelte';

  let { gameId }: { gameId: string } = $props();

  type Row = RolePrios & { present: boolean };
  const PRIOS = [1, 2, 9] as const;
  const ROLES: { key: keyof RolePrios; label: string }[] = [
    { key: 'qb_prio', label: 'QB' },
    { key: 'offense_prio', label: 'Offense' },
    { key: 'defense_prio', label: 'Defense' },
    { key: 'blitz_prio', label: 'Blitz' }
  ];

  let game = $derived(app.games.find((g) => g.id === gameId));
  let rows = $state<Record<string, Row>>({});
  let templates = $state<Game[]>([]);
  let templateId = $state('');
  let message = $state('');
  let errors = $state<Record<string, string>>({});
  let csv = $state<GameDayCsvResult | null>(null);

  const DEFAULT_ROW: Row = { present: false, offense_prio: 9, defense_prio: 9, qb_prio: 9, blitz_prio: 9 };

  function toRows(entries: RosterEntry[]): Record<string, Row> {
    const out: Record<string, Row> = {};
    for (const p of app.players) {
      const e = entries.find((x) => x.player_id === p.id);
      out[p.id] = e
        ? { present: e.present, offense_prio: e.offense_prio, defense_prio: e.defense_prio, qb_prio: e.qb_prio, blitz_prio: e.blitz_prio }
        : { ...DEFAULT_ROW };
    }
    return out;
  }

  async function load() {
    rows = toRows(await store.rosterEntries(gameId));
    const current = game;
    const earlier = app.games
      .filter((g) => g.id !== gameId && (!current || g.date <= current.date))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const withRoster: Game[] = [];
    for (const g of earlier) {
      if (withRoster.length === 3) break;
      if ((await store.rosterOf(g.id)).length) withRoster.push(g);
    }
    templates = withRoster;
    templateId = withRoster[0]?.id ?? '';
  }
  $effect(() => { void gameId; void load(); });

  // Presence is decided here; the list shows every active player plus anyone present on this day.
  let shown = $derived(sortPlayers(app.players).filter((p) => p.active || rows[p.id]?.present));
  let presentCount = $derived(Object.values(rows).filter((r) => r.present).length);
  let warning = $derived(rosterWarning(presentCount));

  function setPrio(id: string, key: keyof RolePrios, value: string) {
    rows[id] = { ...rows[id]!, [key]: Number(value) };
  }
  function togglePresent(id: string) {
    rows[id] = { ...rows[id]!, present: !rows[id]!.present };
  }

  async function copyFrom() {
    if (!templateId) return;
    rows = toRows(await store.rosterEntries(templateId));
    message = 'Vorlage übernommen. Noch nicht gespeichert.';
  }

  async function save() {
    errors = {};
    try {
      const list = Object.entries(rows).map(([player_id, r]) => ({ player_id, ...r }));
      await store.saveGameRoster(gameId, list);
      message = 'Gespeichert.';
      void syncNow();
    } catch (e) {
      if (e instanceof ValidationError) {
        errors = e.errors;
        message = 'Nicht gespeichert: Prioritäten prüfen.';
      } else message = e instanceof Error ? e.message : String(e);
    }
  }

  async function pickCsv(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    csv = parseGameDayCsv(await file.text(), app.players);
  }

  function confirmCsv() {
    if (!csv) return;
    // Players listed in the file are set; players not listed keep their current row.
    const next = { ...rows };
    for (const r of csv.valid) next[r.player_id] = { present: r.present, offense_prio: r.offense_prio, defense_prio: r.defense_prio, qb_prio: r.qb_prio, blitz_prio: r.blitz_prio };
    rows = next;
    message = `${csv.valid.length} Zeilen aus der Datei übernommen. Noch nicht gespeichert.`;
    csv = null;
  }

  function exportCsv() {
    const merged = mergeGameDay(app.players, Object.entries(rows).map(([player_id, r]) => ({ game_id: gameId, player_id, updated_at: 0, ...r })));
    download(`spieltag-${game?.date ?? gameId}.csv`, toCsv([...GAME_DAY_CSV_HEADER], gameDayCsvRows(merged)), 'text/csv');
  }

  function pickGame(id: string) {
    if (id && id !== gameId) go(`setup/${id}`);
  }
</script>

{#if !game}
  <div class="banner error">Spiel nicht gefunden. <a href={href('')}>Zur Übersicht</a></div>
{:else}
  <div class="row between">
    <h1>Spieltag einrichten</h1>
    <a class="btn" href={href(`game/${gameId}`)}>‹ Zurück zum Spiel</a>
  </div>
  {#if message}<div class="banner" role="status" style="margin-bottom:.75rem">{message}</div>{/if}

  <div class="card">
    <div class="row">
      <label class="field grow"><span>Spiel</span>
        <select value={gameId} onchange={(e) => pickGame((e.currentTarget as HTMLSelectElement).value)} data-testid="setup-game">
          {#each app.games as g (g.id)}<option value={g.id}>{dateLabel(g.date)} · {teamName(g.opponent_team_id)}</option>{/each}
        </select>
      </label>
      <p class="grow small muted" style="margin:0 0 0 1rem"><b>{teamName(game.opponent_team_id)}</b> · {dateLabel(game.date)}</p>
    </div>
  </div>

  <div class="card">
    <div class="row between">
      <div>
        <b data-testid="roster-count">Kader: {presentCount}</b>
        {#if warning}<div class="banner warn" style="margin-top:.5rem">{warning}</div>{/if}
      </div>
      <div class="row">
        <label class="field"><span>Vorlage von einem früheren Spieltag</span>
          <select bind:value={templateId} disabled={!templates.length} data-testid="template-select">
            {#each templates as t (t.id)}<option value={t.id}>{dateLabel(t.date)} · {teamName(t.opponent_team_id)}</option>{/each}
            {#if !templates.length}<option value="">keine Vorlage vorhanden</option>{/if}
          </select>
        </label>
        <button type="button" onclick={copyFrom} disabled={!templateId} data-testid="template-copy">Übernehmen</button>
      </div>
    </div>
  </div>

  <div class="card table-wrap">
    <table data-testid="setup-table">
      <thead>
        <tr><th>Kader</th><th>Nr</th><th>Name</th>{#each ROLES as r (r.key)}<th>{r.label}</th>{/each}</tr>
      </thead>
      <tbody>
        {#each shown as p (p.id)}
          <tr class:muted={!rows[p.id]?.present} data-testid="setup-row">
            <td><input type="checkbox" checked={rows[p.id]?.present ?? false} onchange={() => togglePresent(p.id)} aria-label="{p.name} im Kader" data-testid="present-{p.number}" /></td>
            <td>{p.number}</td>
            <td>{p.name}{p.active ? '' : ' (inaktiv)'}</td>
            {#each ROLES as r (r.key)}
              <td>
                <select value={rows[p.id]?.[r.key] ?? 9} disabled={!rows[p.id]?.present} onchange={(e) => setPrio(p.id, r.key, (e.currentTarget as HTMLSelectElement).value)} aria-label="{r.label} {p.name}">
                  {#each PRIOS as n (n)}<option value={n}>{n}</option>{/each}
                </select>
              </td>
            {/each}
          </tr>
        {:else}
          <tr><td colspan="7" class="muted">Keine Spieler in den Stammdaten.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if Object.keys(errors).length}<div class="err">{Object.values(errors).join(' ')}</div>{/if}

  <div class="row" style="margin-top:.75rem">
    <button type="button" class="primary" onclick={save} data-testid="setup-save">Speichern</button>
    <label class="btn" style="display:inline-flex;align-items:center">CSV importieren<input type="file" accept=".csv,text/csv" hidden onchange={pickCsv} data-testid="setup-csv-input" /></label>
    <button type="button" onclick={exportCsv}>CSV exportieren</button>
    {#if message}<span class="small" data-testid="setup-status" style="align-self:center">{message}</span>{/if}
  </div>
  <p class="small muted">Rollen: 1 = höchste Priorität, 2 = Backup, 9 = nicht vorgesehen. Pro Rolle gibt es keine Anzahl-Vorgabe.</p>
{/if}

{#if csv}
  <Dialog title="CSV-Import prüfen" onclose={() => (csv = null)}>
    <p><b>{csv.valid.length}</b> Zeilen können übernommen werden, <b>{csv.invalid.length}</b> sind fehlerhaft. Gespeichert wird erst mit „Speichern“.</p>
    {#if csv.invalid.length}
      <ul class="err">{#each csv.invalid as i (i.row)}<li>Zeile {i.row}: {i.reason}</li>{/each}</ul>
    {/if}
    <div class="row" style="margin-top:1rem">
      <button type="button" class="primary" disabled={!csv.valid.length} onclick={confirmCsv} data-testid="setup-csv-confirm">{csv.valid.length} übernehmen</button>
      <button type="button" onclick={() => (csv = null)}>Abbrechen</button>
    </div>
  </Dialog>
{/if}
