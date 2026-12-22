## 1. Backend und Data-Layer

- [x] 1.1 `signInWithPassword`-Funktion in `packages/data/src/supabase.ts` ergänzen, Fehler wie bei `sendLoginLink` werfen
- [x] 1.2 Unit-Test für die neue Funktion in `packages/data/src/supabase.test.ts` ergänzen

## 2. Settings-Oberfläche

- [x] 2.1 Zweites Anmeldeformular für E-Mail und Passwort in `apps/web/src/pages/SettingsPage.svelte` ergänzen, neben dem Mail-Link-Formular
- [x] 2.2 Passwort nur im Komponentenzustand halten, nicht in localStorage oder Store schreiben
- [x] 2.3 Fehlermeldung bei falschem Passwort anzeigen

## 3. Betrieb

- [ ] 3.1 Gemeinsamen Account im Supabase-Dashboard anlegen, E-Mail bestätigen, Rolle `typist` setzen (manuell, durch Patrick)
- [x] 3.2 Einrichtungsdoku `docs/einrichtung.md` um den Passwort-Login ergänzen

## 4. Verifikation

- [ ] 4.1 Lokal testen: Anmeldung mit Passwort auf einem frischen Browserprofil ohne Mail
- [ ] 4.2 Typist-Account kann Events für sein zugewiesenes Spiel schreiben und keine Kader-Änderungen machen
