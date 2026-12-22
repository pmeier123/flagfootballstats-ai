## Context

Die Anmeldung läuft heute über `signInWithOtp` (Mail-Link), siehe `packages/data/src/supabase.ts` und `apps/web/src/pages/SettingsPage.svelte`. Der Trigger `handle_new_user` legt für jede neue Auth-Identität eine `app_user`-Zeile mit Rolle `viewer` an, außer der erste Nutzer wird `admin`. Rechte werden in Postgres durchgesetzt. Siehe proposal.md für die Motivation.

## Goals / Non-Goals

**Goals**
- Anmeldung per E-Mail und Passwort ohne Mail-Versand.
- Der gemeinsame Account nutzt die vorhandenen Rollen und Zuordnungen.

**Non-Goals**
- Keine Benutzerverwaltung für Passwörter in der App (Anlegen, Zurücksetzen, Ändern) in diesem Change.
- Keine Änderung am Schema oder an RLS.

## Decisions

- **Account-Anlage im Dashboard.** Der gemeinsame Account wird im Supabase-Dashboard mit E-Mail und Passwort angelegt und bestätigt. Der Trigger setzt dann `viewer`; der Admin ändert die Rolle auf `typist` in den Einstellungen. Alternative: eine Edge Function zum Anlegen. Verworfen, weil es für einen einzigen Account Aufwand ohne Nutzen ist.
- **Zwei Formulare statt Ersatz.** Der Passwort-Login kommt neben dem Mail-Link. Der Mail-Link bleibt für persönliche Admin-Accounts. Alternative: Mail-Link ersetzen. Verworfen, weil Admins sonst nur noch über das Passwort rein kämen.
- **`supabase.signInWithPassword`** im bestehenden Data-Layer, gleiche Fehlerbehandlung wie `sendLoginLink`.
- **Passwort wird nicht gespeichert.** Die App hält es nur für den Aufruf im Speicher und schreibt es nicht in localStorage.

## Risks / Trade-offs

- [Passwort wird weitergegeben und bleibt gültig] → Passwort bei Personalwechsel im Dashboard ändern und dem Team neu mitteilen.
- [Shared Account ohne Personenbezug] → Bewusst akzeptiert, siehe proposal.md. Events tragen den gemeinsamen Account als Autor.
- [Mail-Adresse des Accounts ist ein privates Postfach] → Wer das Postfach kontrolliert, kann das Passwort zurücksetzen. Entweder ein eigenes Postfach nutzen oder die Adresse als Risiko akzeptieren.
- [Brute-Force auf das Passwort] → Supabase begrenzt Anmeldeversuche; ein starkes Passwort ist trotzdem Pflicht.

## Migration Plan

1. Account im Supabase-Dashboard anlegen, bestätigen, Rolle `typist` setzen.
2. Code ausliefern. Der Mail-Link bleibt funktionsfähig, es gibt keinen Breaking Change.
3. Rollback: Passwort-Formular entfernen; der Account bleibt in Supabase bestehen und ist ungenutzt.

## Open Questions

Keine.
