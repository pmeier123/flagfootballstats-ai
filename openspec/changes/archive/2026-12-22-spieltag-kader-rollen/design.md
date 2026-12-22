## Context

Priorities currently live on `Player` (`packages/core/src/types.ts`) and are edited on `PlayersPage`. The per-game roster is a separate `RosterEntry` with `present` (`packages/data`, edited on `GamePage`). Capture (`CapturePage`) filters to the game roster and sorts by the global priorities. The app is offline-first with sync through `packages/data` and Supabase (`supabase/migrations`). See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- One page to set presence and all four priorities for a game day.
- Copy from a recent game day.
- Per-game priorities that do not overwrite earlier game days.

**Non-Goals:**
- Validation of role counts or hard limit on roster size.
- Changes to event capture beyond sort order.
- Automatic migration of game day history.

## Decisions

- **Priorities move from `Player` to `RosterEntry`.** Alternative: keep global priorities and reset weekly. Rejected: overwrites history and mixes master data with weekly state.
- **`RosterEntry` gains `qb_prio`, `offense_prio`, `defense_prio`, `blitz_prio`** with the same names as on `Player`, so sort helpers can be reused with a different source.
- **Copy happens in the UI before saving.** Alternative: server-side copy action. Rejected: the page already holds the full state, and a single save keeps the offline sync simple.
- **Soft limit of 15 shown as a warning.** Alternative: hard block. Rejected by the user.
- **CSV is per game day.** It reuses the existing parser shape but applies to roster entries, not master data.

## Risks / Trade-offs

- [Existing data loses its global priorities] → Migration copies current values into the roster entries of games that have a roster, or leaves them at 9 (see Open Questions).
- [Offline clients with old schema] → Sync version bump and test for old-client writes in `packages/data/src/sync.test.ts`.
- [Capture selection lists change order for old games] → Games without setup sort by number, as specified.

## Migration Plan

1. Add columns to `RosterEntry` with default 9 in a new Supabase migration.
2. Copy `players.*_prio` into roster entries of games where the player is present, then drop the columns from `players` (`supabase/migrations/0002_game_day_roster.sql`).
3. Update core types, `roster.ts` (drop prio validation from `validatePlayer`, add roster-entry validation), and sort helpers.
4. Release the new page and the capture sort change together.
Rollback: restore player columns from the migration backup and revert the release.

## Open Questions

Keine. Entschieden: Die bisherigen globalen Prioritäten werden auf alle Spieltage kopiert, in denen der Spieler anwesend ist (Migration 0002 und Dexie-Upgrade v2).
