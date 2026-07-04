# Fahrer-Bot (E2E Driver Simulator) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Maestro-driven bot that logs into the Driver App on an Android emulator and completes the full happy-path route (login → pick route → start → confirm each bin via the manual-QR path → submit → finish) against a staging backend.

**Architecture:** Maestro drives the installed APK black-box via `testID`s. The bot reads each bin's expected QR code directly off the screen (`QR: <value>` text), enters it through the app's existing manual-QR path (which requires the exact code + a reason), and loops over bins until the completion screen appears. The seed route stays fully open/configurable because nothing about the bins is hardcoded.

**Tech Stack:** React Native 0.76 (Android), Maestro (E2E), Jest (guard test for testIDs).

## Global Constraints

- App Android `applicationId`: `com.driverapp` (verbatim; used as Maestro `appId`).
- Backend base URL must be **HTTPS** — `src/services/api.js:17` rejects non-https. Staging must be an HTTPS host.
- Backend URL resolution: if `AsyncStorage['server_url']` is unset, login falls back to `appConfig.SERVER_URL` (`src/screens/LoginScreen.js:154-156`). The staging build sets the backend by editing `src/config/appConfig.js` → `SERVER_URL`.
- Manual-QR path requires BOTH the exact bin code AND a non-empty reason (`src/screens/ActiveRouteScreen.js:227-243`).
- `testID` additions must not change any app logic — attributes only.
- Emulator device locale is assumed **English** (the final route-completion dialog is a native `Alert` tapped by its localized "Done" text; the rest of the flow is language-independent via `testID`s).
- Secrets (company, username, password) are passed as Maestro env vars (`-e KEY=VALUE`), never committed.

---

## File Structure

- `src/screens/LoginScreen.js` — add testIDs to company/username/password inputs + login button.
- `src/screens/RouteListScreen.js` — add testID to the route "open" button.
- `src/screens/RouteOverviewScreen.js` — add testID to the "start route" button.
- `src/screens/ActiveRouteScreen.js` — add testIDs to the on-screen QR value, manual-entry open/input/reason/confirm, fill-step buttons, and submit button.
- `__tests__/e2e-testids.test.js` — Jest guard test asserting every required testID literal exists in the source (runnable now, no emulator).
- `.maestro/config.yaml` — shared Maestro config (appId, env defaults).
- `.maestro/flows/01-login.yaml` — login → land on route list.
- `.maestro/helpers/collect-bin.yaml` — reusable sub-flow: confirm one bin via manual QR + submit.
- `.maestro/flows/02-happy-path.yaml` — full run (login subflow + bin loop + finish).
- `README-e2e.md` — setup: install Maestro, build/point staging APK, run the flow.

---

### Task 1: Instrument the critical path with testIDs

**Files:**
- Test: `__tests__/e2e-testids.test.js` (create)
- Modify: `src/screens/LoginScreen.js`
- Modify: `src/screens/RouteListScreen.js`
- Modify: `src/screens/RouteOverviewScreen.js`
- Modify: `src/screens/ActiveRouteScreen.js`

**Interfaces:**
- Produces (these exact `testID` strings become Maestro selectors used in Tasks 3–4):
  `login-company`, `login-username`, `login-password`, `login-submit`,
  `route-open`, `route-start`,
  `bin-qr-value`, `bin-manual-open`, `bin-manual-input`, `bin-manual-reason`,
  `bin-manual-confirm`, `fill-${step}` (e.g. `fill-50`), `bin-submit`.

- [ ] **Step 1: Write the failing guard test**

Create `__tests__/e2e-testids.test.js`:

```javascript
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

describe('E2E critical-path testIDs', () => {
  test('LoginScreen has login testIDs', () => {
    const src = read('src/screens/LoginScreen.js');
    for (const id of ['login-company', 'login-username', 'login-password', 'login-submit']) {
      expect(src).toContain(`testID="${id}"`);
    }
  });

  test('RouteListScreen has route-open testID', () => {
    expect(read('src/screens/RouteListScreen.js')).toContain('testID="route-open"');
  });

  test('RouteOverviewScreen has route-start testID', () => {
    expect(read('src/screens/RouteOverviewScreen.js')).toContain('testID="route-start"');
  });

  test('ActiveRouteScreen has bin testIDs', () => {
    const src = read('src/screens/ActiveRouteScreen.js');
    for (const id of [
      'bin-qr-value',
      'bin-manual-open',
      'bin-manual-input',
      'bin-manual-reason',
      'bin-manual-confirm',
      'bin-submit',
    ]) {
      expect(src).toContain(`testID="${id}"`);
    }
    // Fill-step buttons use a template literal testID.
    expect(src).toContain('testID={`fill-${step}`}');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest e2e-testids -i`
Expected: FAIL — all four tests fail because no `testID`s exist yet.

- [ ] **Step 3: Add testIDs to LoginScreen**

In `src/screens/LoginScreen.js`, add `testID` to the three inputs and the login button (attributes only, no logic change):

```jsx
          <TextInput
            testID="login-company"
            style={[styles.input, companyLocked && styles.inputLocked]}
            placeholder={t('company_placeholder')}
            value={companyName}
            onChangeText={setCompanyName}
            autoCapitalize="words"
            autoCorrect={false}
            editable={!companyLocked}
          />

          <Text style={styles.label}>{t('username')}</Text>
          <TextInput
            testID="login-username"
            style={styles.input}
            placeholder={t('username_placeholder')}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>{t('password')}</Text>
          <TextInput
            testID="login-password"
            style={styles.input}
            placeholder={t('password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity
            testID="login-submit"
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}>
```

- [ ] **Step 4: Add testID to RouteListScreen**

In `src/screens/RouteListScreen.js`, add `testID="route-open"` to the route "open" button (the `TouchableOpacity` whose `onPress` navigates to `RouteOverview`, around line 230):

```jsx
          testID="route-open"
          onPress={() => navigation.navigate('RouteOverview', {route: item})}>
          <Text style={styles.startButtonText}>{t('view_route')}</Text>
```

- [ ] **Step 5: Add testID to RouteOverviewScreen**

In `src/screens/RouteOverviewScreen.js`, add `testID="route-start"` to the start-route button (the `TouchableOpacity` whose `onPress` does `navigation.replace('ActiveRoute', ...)`, around line 264):

```jsx
          testID="route-start"
          onPress={() => navigation.replace('ActiveRoute', {route})}>
          <Text style={styles.startButtonText}>{t('start_route')}</Text>
```

- [ ] **Step 6: Add testIDs to ActiveRouteScreen**

In `src/screens/ActiveRouteScreen.js`:

(a) The on-screen QR value (around line 344):

```jsx
              <Text testID="bin-qr-value" style={styles.binQR}>QR: {qrCode}</Text>
```

(b) The "enter manual" button (around line 368):

```jsx
              <TouchableOpacity
                testID="bin-manual-open"
                style={styles.manualButton}
                onPress={() => setManualModalVisible(true)}>
```

(c) The manual-code input (inside the manual modal, the `manualCode` `TextInput`):

```jsx
              <TextInput
                testID="bin-manual-input"
                style={styles.modalInput}
                placeholder={t('bin_code_placeholder')}
                value={manualCode}
                onChangeText={setManualCode}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={100}
              />
```

(d) The manual-reason input (the `manualReason` `TextInput`):

```jsx
              <TextInput
                testID="bin-manual-reason"
                style={[styles.modalInput, styles.modalInputMultiline]}
                placeholder={t('manual_reason_placeholder')}
                value={manualReason}
                onChangeText={setManualReason}
                multiline
                numberOfLines={3}
                maxLength={500}
              />
```

(e) The manual confirm button (around line 416):

```jsx
                <TouchableOpacity testID="bin-manual-confirm" style={styles.modalConfirm} onPress={handleManualSubmit}>
```

(f) The fill-step buttons (the `FILL_STEPS.map`, around line 444):

```jsx
                <TouchableOpacity
                  key={step}
                  testID={`fill-${step}`}
                  style={[styles.fillStep, fillPercentage === step && styles.fillStepActive]}
                  onPress={() => setFillPercentage(step)}>
```

(g) The submit button (around line 506):

```jsx
          <TouchableOpacity
            testID="bin-submit"
            style={[styles.submitButton, submitting && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}>
```

- [ ] **Step 7: Run the test to verify it passes**

Run: `npx jest e2e-testids -i`
Expected: PASS — all four tests green.

- [ ] **Step 8: Commit**

```bash
git add __tests__/e2e-testids.test.js src/screens/LoginScreen.js src/screens/RouteListScreen.js src/screens/RouteOverviewScreen.js src/screens/ActiveRouteScreen.js
git commit -m "test(e2e): instrument critical path with testIDs for driver bot"
```

---

### Task 2: Maestro config + setup docs

**Files:**
- Create: `.maestro/config.yaml`
- Create: `README-e2e.md`

**Interfaces:**
- Consumes: nothing.
- Produces: `appId: com.driverapp` convention and env-var names `COMPANY`, `DRIVER_USER`, `DRIVER_PASS` used by Tasks 3–4.

- [ ] **Step 1: Install Maestro (one-time, local machine)**

Run:
```bash
curl -Ls "https://get.maestro.mobile.dev" | bash
maestro --version
```
Expected: prints a Maestro version (e.g. `1.x.x`). If `maestro` is not found, add `~/.maestro/bin` to `PATH` as the installer instructs.

- [ ] **Step 2: Create `.maestro/config.yaml`**

```yaml
# Shared Maestro configuration for the driver bot.
# Secrets are provided at run time via `maestro test -e KEY=VALUE ...`.
appId: com.driverapp
```

- [ ] **Step 3: Create `README-e2e.md`**

```markdown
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

## Scope

Happy path only. Offline sync, error cases, real camera scans, iOS, and CI are
out of scope (see `docs/superpowers/specs/2026-07-03-driver-bot-e2e-design.md`).
```

- [ ] **Step 4: Verify files exist**

Run: `ls .maestro/config.yaml README-e2e.md && maestro --version`
Expected: both paths listed and a Maestro version printed.

- [ ] **Step 5: Commit**

```bash
git add .maestro/config.yaml README-e2e.md
git commit -m "chore(e2e): add Maestro config and driver-bot setup docs"
```

---

### Task 3: Login flow

**Files:**
- Create: `.maestro/flows/01-login.yaml`

**Interfaces:**
- Consumes: testIDs `login-company`, `login-username`, `login-password`, `login-submit` (Task 1); env `COMPANY`, `DRIVER_USER`, `DRIVER_PASS` (Task 2).
- Produces: a reusable login sub-flow that leaves the app on the route list (asserted via `route-open` visible).

- [ ] **Step 1: Create `.maestro/flows/01-login.yaml`**

```yaml
appId: com.driverapp
---
- launchApp:
    clearState: true

- tapOn:
    id: "login-company"
- inputText: "${COMPANY}"

- tapOn:
    id: "login-username"
- inputText: "${DRIVER_USER}"

- tapOn:
    id: "login-password"
- inputText: "${DRIVER_PASS}"

- hideKeyboard

- tapOn:
    id: "login-submit"

# Landed on the route list: at least one route is openable.
- assertVisible:
    id: "route-open"
```

- [ ] **Step 2: Run the login flow (requires emulator + staging APK)**

Run:
```bash
maestro test \
  -e COMPANY="<company>" -e DRIVER_USER="<user>" -e DRIVER_PASS="<pass>" \
  .maestro/flows/01-login.yaml
```
Expected: Flow passes; final `assertVisible id=route-open` succeeds (route list shown). If it fails at login, re-check staging URL, account, and that the seed route has status `planned`.

- [ ] **Step 3: Commit**

```bash
git add .maestro/flows/01-login.yaml
git commit -m "feat(e2e): add Maestro login flow"
```

---

### Task 4: Bin sub-flow + full happy-path flow

**Files:**
- Create: `.maestro/helpers/collect-bin.yaml`
- Create: `.maestro/flows/02-happy-path.yaml`

**Interfaces:**
- Consumes: login flow `01-login.yaml` (Task 3); testIDs `route-open`, `route-start`, `bin-qr-value`, `bin-manual-open`, `bin-manual-input`, `bin-manual-reason`, `bin-manual-confirm`, `fill-50`, `bin-submit` (Task 1).
- Produces: `02-happy-path.yaml` — the runnable end-to-end driver bot.

- [ ] **Step 1: Create `.maestro/helpers/collect-bin.yaml`**

Reads the on-screen QR (`QR: <value>`), strips the `QR: ` prefix, enters it via the
manual path with a fixed reason, picks a 50% fill level, and submits.

```yaml
appId: com.driverapp
---
# Read the expected QR code shown on the bin card ("QR: <value>").
- copyTextFrom:
    id: "bin-qr-value"
- evalScript: ${output.qr = maestro.copiedText.replace('QR: ', '').trim()}

# Open the manual-entry modal and enter the exact code + a reason.
- tapOn:
    id: "bin-manual-open"
- tapOn:
    id: "bin-manual-input"
- inputText: ${output.qr}
- tapOn:
    id: "bin-manual-reason"
- inputText: "E2E automated run"
- hideKeyboard
- tapOn:
    id: "bin-manual-confirm"

# Pick a fill level (50%) and submit this bin.
- tapOn:
    id: "fill-50"
- tapOn:
    id: "bin-submit"
```

- [ ] **Step 2: Create `.maestro/flows/02-happy-path.yaml`**

Logs in, opens the first route, starts it, collects every bin (loop until the
native "Route Complete" dialog appears), then dismisses it.

```yaml
appId: com.driverapp
---
- runFlow: 01-login.yaml

# Open the first planned route and start it.
- tapOn:
    id: "route-open"
- assertVisible:
    id: "route-start"
- tapOn:
    id: "route-start"

# Collect bins until the completion dialog shows up.
- repeat:
    while:
      notVisible: "Route Complete"
    commands:
      - runFlow: ../helpers/collect-bin.yaml

# Dismiss the native completion dialog (English locale).
- tapOn: "Done"

# Back on the route list.
- assertVisible:
    id: "route-open"
```

- [ ] **Step 3: Run the full happy-path flow (requires emulator + staging APK + seed route)**

Run:
```bash
maestro test \
  -e COMPANY="<company>" -e DRIVER_USER="<user>" -e DRIVER_PASS="<pass>" \
  .maestro/flows/02-happy-path.yaml
```
Expected: Flow passes end-to-end; every bin is confirmed and submitted, the
"Route Complete" dialog is dismissed, and the app returns to the route list.
Verify on the staging backend that a collection was recorded for each bin.

> If the completion text differs, confirm the emulator locale is English (the
> `route_complete` string is "Route Complete" in `src/locales/en.json`). For a
> German device, change the `notVisible`/`tapOn` texts to the `de.json` values.

- [ ] **Step 4: Commit**

```bash
git add .maestro/helpers/collect-bin.yaml .maestro/flows/02-happy-path.yaml
git commit -m "feat(e2e): add driver-bot happy-path flow with bin loop"
```

---

## Notes for the executor

- **Tasks 1–2 are runnable in any environment.** Task 1's Jest test and Task 2's file/version checks need no emulator.
- **Tasks 3–4 require a running Android emulator with the staging APK installed and a seeded planned route.** Their verification steps are `maestro test` runs against that setup — do not mark them complete without a green Maestro run.
- Keep credentials out of git — always pass them via `-e`.
