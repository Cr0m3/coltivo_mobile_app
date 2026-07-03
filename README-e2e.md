# Driver Bot — E2E (Maestro)

A Maestro flow that drives the real Driver App through the happy path against a
staging backend: login → open a planned route → start it → confirm every bin via
the manual-QR path → submit → finish.

## Prerequisites

- Android emulator running (Pixel 7, API 35 — see main README).
- Maestro installed: `curl -Ls "https://get.maestro.mobile.dev" | bash`
- A **staging** backend (HTTPS), a dedicated test-driver account, and one seeded
  **planned** route with at least one bin.

## Point the app at staging

The app reads its backend from `appConfig.SERVER_URL` on first login when no URL
is stored (`src/config/appConfig.js`). For a staging build, set:

```js
// src/config/appConfig.js
SERVER_URL: 'https://<your-staging-host>',
```

Then build & install a fresh debug APK on the emulator:

```bash
npm run android
```

> The flow starts with `clearState`, so any previously stored `server_url` is
> wiped and the app falls back to `appConfig.SERVER_URL`.

## Run the bot

```bash
maestro test \
  -e COMPANY="<company name>" \
  -e DRIVER_USER="<driver username>" \
  -e DRIVER_PASS="<driver password>" \
  .maestro/flows/02-happy-path.yaml
```

The bot reads each bin's expected QR code off the screen and enters it through
the manual path with the reason `E2E automated run`, so the seed route's bin
codes do not need to be configured.

> The flow dismisses native/i18n dialog buttons by their rendered text
> ("OK" after each bin submit, "Done" at route completion), so it assumes an
> **English device locale** on the emulator.

## Scope

Happy path only. Offline sync, error cases, real camera scans, iOS, and CI are
out of scope (see `docs/superpowers/specs/2026-07-03-driver-bot-e2e-design.md`).
