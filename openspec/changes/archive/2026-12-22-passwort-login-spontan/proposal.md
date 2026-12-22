## Why

Am Spieltag soll sich jemand am Handy in Sekunden anmelden können. Der Mail-Link (und auch der Code) kostet pro neuem Browser einen Mail-Umweg und bremst den Erfassungsstart aus. Das Team braucht keine Nachvollziehbarkeit pro Person bei der Erfassung, nur einen schnellen, gemeinsamen Erfassungszugang.

## What Changes

- Neuer Anmeldeweg per E-Mail und Passwort für einen gemeinsamen Erfassungs-Account (Rolle `typist`).
- Der bestehende Mail-Link-Login bleibt für persönliche Accounts (z. B. Admins) erhalten.
- Die Anforderung „Passwordless login“ aus `build-flag-football-stats-app` wird um den Passwort-Weg ergänzt. Das ist eine bewusste Abweichung von der ursprünglichen Festlegung, dass keine Passwörter gespeichert werden.
- Der gemeinsame Account wird manuell im Supabase-Dashboard angelegt; die Rolle wird danach in den Einstellungen auf `typist` gesetzt.

## Capabilities

### New Capabilities

- `password-login`: Anmeldung per E-Mail und Passwort für einen gemeinsamen Erfassungs-Account, koexistierend mit dem Mail-Link-Login.

### Modified Capabilities

(keine: die Hauptspecs liegen noch nicht unter `openspec/specs/`; die Ergänzung zur „Passwordless login“-Anforderung steht im neuen Capability.)

## Impact

- `packages/data/src/supabase.ts`: neue Funktion für `signInWithPassword`.
- `apps/web/src/pages/SettingsPage.svelte`: zweites Anmeldeformular für Passwort.
- Keine Schema-Änderung: der gemeinsame Account nutzt die bestehenden Rollen und die bestehende `typists`-Zuordnung.
- Betrieb: Passwort und Account-Pflege liegen im Supabase-Dashboard. Das Passwort wird an das Team verteilt und bei Personalwechsel geändert.
