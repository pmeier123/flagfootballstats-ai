## Why

Vor jedem Spieltag werden Kader und Rollen (QB, Offense, Defense, Blitz) heute auf zwei Seiten gepflegt: Spielerprioritäten in der Spielerverwaltung, Kader im Spiel. Die Prioritäten gelten global und überschreiben sich von Woche zu Woche. Eine Wochen-Aktualisierung per CSV ist nicht möglich, weil der Import bestehende Nummern ablehnt. Ziel ist eine Seite, auf der Kader und Rollen pro Spieltag gepflegt werden, mit Übernahme aus einem der letzten Spieltage.

## What Changes

- Spielerstammdaten behalten Nummer, Name und `active`. Die globalen Prioritäten (offense, defense, qb, blitz) entfallen auf dem Spieler. **BREAKING**
- Jeder Spieltags-Eintrag (`RosterEntry`) enthält `present` sowie die vier Prioritäten.
- Neue Seite zum Pflegen des Spieltags: Kader anhaken, Rollen je Spieler vergeben (1, 2 oder 9), speichern.
- Der Kader hat einen Richtwert von 15 Spielern. Ab 16 erscheint ein Hinweis, speichern bleibt möglich. Keine harte Sperre.
- Keine Validierung der Rollen: beliebig viele Spieler dürfen 1, 2 oder 9 sein.
- Vorlage: Kader und Rollen können von einem der letzten drei Spieltage übernommen werden. Die Übernahme ersetzt die Auswahl auf der Seite, bevor gespeichert wird.
- Die Erfassung sortiert Auswahllisten nach den Prioritäten des Spieltags. Ohne Setup gilt überall 9.
- CSV-Import und -Export beziehen sich auf den Spieltag, nicht auf die Stammdaten.

## Capabilities

### New Capabilities
- `game-day-roster`: Kader und Rollenprioritäten pro Spieltag, Übernahme aus einem früheren Spieltag, Richtwert 15 als Hinweis.

### Modified Capabilities
<!-- Die Spec roster-management (im Change build-flag-football-stats-app) beschreibt die globalen Prioritäten.
     Sie wird durch game-day-roster abgelöst. Ob das als Modified oder als Ersatz gilt, ist mit dem
     Synchronisieren der Specs zu klären; bis dahin bleibt dieses Feld leer. -->

## Impact

- Datenmodell (`packages/core/src/types.ts`): `Player` verliert die Prioritätsfelder, `RosterEntry` erhält `present` und die Prioritäten.
- Datenbank (`supabase/migrations`): neue Migration für die Spalten und das Entfernen der Spieler-Prioritäten.
- Offline-Sync (`packages/data`): Sync und Tests müssen die neuen Felder der Spieltags-Einträge übertragen.
- Web (`apps/web`): `PlayersPage` verliert Prioritätsspalten und den Prioritäts-Dialog. Neue Seite für Spieltag-Setup. `GamePage` Kaderabschnitt wird in die neue Seite überführt. `CapturePage` sortiert nach Spieltags-Prioritäten.
- Core (`packages/core/src/roster.ts`): CSV-Parser und `validatePlayer` ohne Prioritätsfelder, Sortierung nach Spieltags-Einträgen.
- Offen: Übernahme der bisherigen globalen Prioritäten in den nächsten Spieltag oder Start bei 9.
