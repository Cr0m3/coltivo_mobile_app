# Fahrer-Bot (E2E Driver Simulator) — Design

**Datum:** 2026-07-03
**Status:** Approved (Design), Spec-Review ausstehend
**Projekt:** coltivo_mobile_app (Driver App — React Native / Android)

## 1. Ziel & Umfang

Ein **Maestro-basierter Fahrer-Bot**, der auf einem Android-Emulator die echte
Driver-App durch den kompletten **Happy Path** eines Müllsammel-Fahrers steuert:

> einloggen → Route wählen → Route starten → jeden Behälter per manuellem
> QR-Pfad bestätigen, Füllstand setzen, absenden → Route abschließen.

Der Bot läuft gegen ein **Staging-Backend** mit einem dedizierten Test-Fahrer-Account
und einer vorab geseedeten, geplanten Route.

### In Scope
- End-to-End-Steuerung der echten App über Maestro (black-box, gegen die APK).
- Happy Path (kein Fehlerpfad).
- „Scannen" von Behältern über den **manuellen QR-Eingabepfad** der App (keine Kamera).
- Konfiguration von Credentials/Company/QR-Daten per Environment-Variablen.
- Gezielte, minimal-invasive `testID`-Ergänzungen am kritischen Pfad der App.

### Out of Scope (YAGNI — später nachrüstbar)
- Offline-Sync-Szenario.
- Fehler-/Edge-Cases (falscher QR, Skip, Überfüllung, ungültiger Login, 401).
- Echte Kamera-QR-Scans.
- iOS.
- CI/CD-Integration.

## 2. Kontext (bestehende App)

Fahrer-Reise laut Code:

1. **LoginScreen** — Company-Feld (`companyName`), Credentials, Sprachwahl, optionaler
   Config-QR-Scanner. Login per `POST /users/login` → `{token, user}`.
2. **RouteListScreen** — Liste geplanter Routen; „view_route" → RouteOverview.
3. **RouteOverviewScreen** — Stopps/Behälter in Reihenfolge; „start_route" → ActiveRoute.
4. **ActiveRouteScreen** — pro Behälter: „scan_qr" ODER „enter_manual", Füllstand-Auswahl,
   optionale Überfüllung, „submit"/„skip"; nach letztem Behälter Abschluss-Dialog → RouteList.

Relevante technische Fakten:
- Backend-URL liegt in `AsyncStorage['server_url']`; fehlt sie, fällt der Login auf
  `appConfig.SERVER_URL` zurück (`src/screens/LoginScreen.js:154-156`).
- `src/services/api.js` akzeptiert **nur HTTPS**-URLs als `baseURL` (`:17`).
- Es existiert ein **manueller QR-Fallback** (`qrManual`, „enter_manual" →
  `handleManualSubmit`, `[Manual QR]`-Note in `src/screens/ActiveRouteScreen.js:244`).
- Die App enthält aktuell **0 `testID`s**.

## 3. Architektur

- **Maestro** treibt die installierte APK über sichtbare Elemente / `testID`s.
- **Staging-APK:** Build mit `appConfig.SERVER_URL = <staging-url>`, damit der Bot ohne
  Kamera-Config-Scan aufs Staging zeigt. (Der Wert wird beim ersten Login-Versuch als
  `server_url` persistiert.)
- **Manueller QR-Pfad statt Kamera:** Der Bot tippt „enter_manual"
  (`ActiveRouteScreen.js:368`) und trägt den erwarteten QR-Code des jeweiligen Behälters
  ein. Keine Kamera-Simulation nötig.
- **Konfiguration per Env-Vars** (keine Secrets im Repo):
  `DRIVER_USER`, `DRIVER_PASS`, `COMPANY`, sowie die erwarteten QR-Codes/Füllwerte der
  Seed-Route (z.B. als kommaseparierte Liste `BIN_QRS`).

## 4. Gezielte App-Änderung: testIDs

Damit der Bot nicht an übersetzten Texten (7 Sprachen) hängt, werden `testID`s an den
Elementen des kritischen Pfads ergänzt. Minimal-invasiv, keine Logikänderung.

Voraussichtliche testIDs:

| Screen | Element | testID |
|--------|---------|--------|
| Login | Company-Feld | `login-company` |
| Login | User-Feld | `login-username` |
| Login | Passwort-Feld | `login-password` |
| Login | Login-Button | `login-submit` |
| RouteList | Route-Karte / „view_route" | `route-card` / `route-view` |
| RouteOverview | „start_route" | `route-start` |
| ActiveRoute | „enter_manual" | `bin-manual-open` |
| ActiveRoute | Manual-Input | `bin-manual-input` |
| ActiveRoute | Manual-Confirm | `bin-manual-confirm` |
| ActiveRoute | Füllstand-Button | `fill-<step>` |
| ActiveRoute | „submit" | `bin-submit` |
| ActiveRoute | „done" (Abschluss) | `route-done` |

(Die genaue Liste/Benennung wird im Implementierungsplan finalisiert.)

## 5. Verzeichnisstruktur

```
.maestro/
  config.yaml              # gemeinsame Env-Defaults
  flows/
    01-login.yaml          # Login + Landing auf RouteList
    02-happy-path.yaml     # kompletter Durchlauf (nutzt 01 + helper als subflow)
  helpers/
    collect-bin.yaml       # wiederverwendbarer Sub-Flow: 1 Behälter manuell erfassen
README-e2e.md              # Setup: Emulator, Staging-APK bauen, maestro test ausführen
```

## 6. Ablauf (Happy Path)

1. `launchApp` mit `clearState` → sauberer Start.
2. Sprache deterministisch fixieren (z.B. Englisch/Deutsch).
3. Login: Company + User + Pass eintippen → Login-Button.
4. Warten auf RouteList → erste Route öffnen → RouteOverview → „start_route".
5. Pro Behälter (Loop über die bekannten Seed-Behälter): „enter_manual" →
   QR-Code eintippen → bestätigen → Füllstand wählen → „submit".
6. Nach letztem Behälter: Abschluss-Dialog „done" → zurück auf RouteList.
7. Assertions unterwegs: erwartete Screens/Texte sichtbar (z.B. QR-Verifikation,
   nächster Behälter, Abschluss).

## 7. Ausführung

```bash
# Emulator läuft, Staging-APK gebaut & installiert
export DRIVER_USER=... DRIVER_PASS=... COMPANY=...
export BIN_QRS="QR-001,QR-002,QR-003"
maestro test .maestro/flows/02-happy-path.yaml
```

## 8. Offene Punkte (vor/während Implementierung zu klären)

- Konkrete Staging-URL, Test-Account und Seed-Route (Behälter-QRs, Reihenfolge, Füllwerte).
- Ob ein separates Build-Flavor/Skript für die Staging-APK gewünscht ist oder ein manuelles
  Umsetzen von `appConfig.SERVER_URL` genügt.
- Finale testID-Benennung.

## 9. Erfolgskriterien

- `maestro test` durchläuft den Happy Path grün gegen das Staging-Backend.
- Für jeden Seed-Behälter wird serverseitig eine Sammlung erzeugt (im Staging verifizierbar).
- Der Flow ist sprachunabhängig (läuft über `testID`s, nicht über UI-Texte).
