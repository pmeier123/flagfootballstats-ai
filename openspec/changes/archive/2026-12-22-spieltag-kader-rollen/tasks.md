## 1. Datenmodell und Migration

- [x] 1.1 Core-Typen: `RosterEntry` um `present` und die vier Prioritäten erweitern, `Player` ohne Prioritätsfelder
- [x] 1.2 Supabase-Migration: Spalten an `roster`-Einträgen mit Standard 9 anlegen
- [x] 1.3 Supabase-Migration: Spielerprioritäten entfernen, bestehende Werte auf alle Spieltage kopieren, in denen der Spieler anwesend ist
- [x] 1.4 Sync in `packages/data` auf die neuen Felder anpassen, Tests in `sync.test.ts` ergänzen

## 2. Core-Logik

- [x] 2.1 `validatePlayer` ohne Prioritätsprüfung, Nummern-Eindeutigkeit bleibt
- [x] 2.2 Sortierfunktion für Auswahllisten auf Spieltags-Einträge umstellen
- [x] 2.3 CSV-Export und -Import je Spieltag mit Spalten number, name, present, offense_order, defense_order, qb_order, blitz_order
- [x] 2.4 Tests für Sortierung (Fall ohne Setup, alle 9) und CSV-Import mit fehlerhaften Zeilen

## 3. Seite Spieltag-Setup

- [x] 3.1 Neue Seite mit Spielauswahl, Liste aller Spieler, Anwesenheit und Rollen-Auswahl (1, 2, 9)
- [x] 3.2 Richtwert-Hinweis bei mehr als 15 anwesenden Spielern, Speichern bleibt möglich
- [x] 3.3 Vorlage: Übernahme aus den letzten drei Spieltagen, ersetzt die Auswahl bis zum Speichern
- [x] 3.4 CSV-Import und -Export auf der Seite anbinden

## 4. Bestehende Seiten anpassen

- [x] 4.1 `PlayersPage`: Prioritätsspalten und Prioritäts-Dialog entfernen
- [x] 4.2 `GamePage`: Kaderabschnitt durch Link zur Spieltag-Seite ersetzen
- [x] 4.3 `CapturePage`: Sortierung nach Spieltags-Prioritäten, Hinweis bei fehlendem Setup bleibt

## 5. Prüfung

- [x] 5.1 End-to-End-Test: Setup anlegen, Vorlage übernehmen, Erfassung zeigt sortierte Listen
- [x] 5.2 Offline-Test: Setup ohne Verbindung speichern, danach synchronisieren
