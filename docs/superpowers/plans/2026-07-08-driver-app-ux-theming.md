# Driver App UX & Theming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the Coltivo driver app to production quality: Coltivo-green branding with a central theme, Android-15 edge-to-edge safety, persistent route progress with a leave guard, honest GPS reporting, 48 dp touch targets, and non-blocking toasts instead of alert floods.

**Architecture:** A new `src/theme.js` token module becomes the single source for colors/spacing/radii/shadows; every screen imports it. Route progress moves into a small AsyncStorage-backed service (`src/services/routeProgress.js`). A reusable `Toast` component replaces success `Alert`s in the active-route flow. SafeArea handling is added app-wide via `react-native-safe-area-context` (already installed, currently unused).

**Tech Stack:** React Native 0.76.7 (plain JS, no TS), react-navigation native-stack, AsyncStorage, react-native-safe-area-context 4.x, Jest (repo convention: static source-scan tests + pure-function unit tests), Maestro for e2e.

## Global Constraints

- All UI strings go through i18next; the 7 locale files (`en, de, pl, tr, hu, ro, cs`) must stay key-synchronized (currently 98 keys each; this plan adds 4 → 102).
- These testIDs must keep existing verbatim (enforced by `__tests__/e2e-testids.test.js`): `login-company`, `login-username`, `login-password`, `login-submit`, `route-open`, `route-start`, `bin-qr-value`, `bin-manual-open`, `bin-manual-input`, `bin-manual-reason`, `bin-manual-confirm`, `bin-submit`, `` testID={`fill-${step}`} ``.
- Brand primary color: `#1e7e34` (Coltivo green). Accent: `#f97316` (orange). After Task 2, no screen/component may contain the literal `#2563eb`.
- App display name: `Coltivo Driver` (native `strings.xml`, `app.json`, and the `app_title` i18n key in all 7 locales).
- Android: minSdk 24, target/compileSdk 35, `applicationId com.driverapp` (do NOT change the applicationId — Maestro flows reference it).
- Verification commands: `npx jest` (all tests) and `npx eslint App.js src __tests__` (lint). Both must pass at every commit.
- Commit messages follow the repo convention `type(scope): message` (see `git log`), each ending with the line `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- Do not modify: `src/services/api.js`, `src/services/secureStorage.js`, `src/services/sync.js`, `android/app/build.gradle` — out of scope for this plan.

---

### Task 1: Theme token module

**Files:**
- Create: `src/theme.js`
- Test: `__tests__/theme.test.js`

**Interfaces:**
- Produces: named exports `colors` (object of hex strings), `spacing` (`{xs:4, sm:8, md:12, lg:16, xl:24}`), `radii` (`{sm:6, md:8, lg:12, xl:16, pill:20}`), `shadow` (`{card}` style object), `touch` (`{minTarget: 48}`). All later tasks import from `'../theme'` (screens/components) — there is no default export.

- [ ] **Step 1: Write the failing test**

Create `__tests__/theme.test.js`:

```js
const {colors, spacing, radii, shadow, touch} = require('../src/theme');

describe('theme tokens', () => {
  test('brand colors are Coltivo green + orange accent', () => {
    expect(colors.primary).toBe('#1e7e34');
    expect(colors.accent).toBe('#f97316');
  });

  test('core palette tokens exist', () => {
    for (const key of [
      'primaryDark',
      'primaryTintBg',
      'primaryTintBorder',
      'background',
      'surface',
      'text',
      'textSecondary',
      'textMuted',
      'border',
      'borderLight',
      'inputBg',
      'danger',
      'dangerBright',
      'warning',
      'success',
      'successBg',
      'successText',
      'manualBg',
      'manualText',
      'overfill',
      'white',
    ]) {
      expect(colors[key]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  test('spacing, radii, shadow, touch', () => {
    expect(spacing).toEqual({xs: 4, sm: 8, md: 12, lg: 16, xl: 24});
    expect(radii).toEqual({sm: 6, md: 8, lg: 12, xl: 16, pill: 20});
    expect(shadow.card.elevation).toBe(2);
    expect(touch.minTarget).toBe(48);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/theme.test.js`
Expected: FAIL with `Cannot find module '../src/theme'`

- [ ] **Step 3: Write the implementation**

Create `src/theme.js`:

```js
// Central design tokens. Screens must not hardcode colors — import from here.
export const colors = {
  // Brand
  primary: '#1e7e34', // Coltivo green
  primaryDark: '#14571f',
  primaryTintBg: '#e8f5e9', // light green surface (active states, locked inputs)
  primaryTintBorder: '#a5d6a7',
  accent: '#f97316', // Coltivo orange

  // Neutrals
  background: '#f0f2f5',
  surface: '#ffffff',
  text: '#1a1a2e',
  textSecondary: '#666666',
  textMuted: '#888888',
  border: '#dddddd',
  borderLight: '#eeeeee',
  inputBg: '#fafafa',
  white: '#ffffff',

  // Semantic
  danger: '#c0392b',
  dangerBright: '#e74c3c',
  warning: '#f39c12',
  success: '#2ecc71',
  successBg: '#dcfce7',
  successText: '#166534',
  manualBg: '#fef9c3', // manual-QR-entry banner
  manualText: '#854d0e',
  overfill: '#7c3aed',
};

export const spacing = {xs: 4, sm: 8, md: 12, lg: 16, xl: 24};

export const radii = {sm: 6, md: 8, lg: 12, xl: 16, pill: 20};

export const shadow = {
  card: {
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
};

// Material minimum touch target (dp)
export const touch = {minTarget: 48};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/theme.test.js`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/theme.js __tests__/theme.test.js
git commit -m "feat(theme): add central design tokens with Coltivo green branding

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 2: Apply theme to all screens and components

**Files:**
- Modify: `src/screens/LoginScreen.js`, `src/screens/RouteListScreen.js`, `src/screens/RouteOverviewScreen.js`, `src/screens/ActiveRouteScreen.js`, `src/components/OfflineBanner.js`
- Test: `__tests__/theme-usage.test.js`

**Interfaces:**
- Consumes: `import {colors, shadow} from '../theme';` (Task 1)
- Produces: no literal `#2563eb`, `#eff6ff`, `#bfdbfe`, `#f0f4ff`, `#dbeafe` anywhere under `src/`. Visual behavior otherwise unchanged.

- [ ] **Step 1: Write the failing test**

Create `__tests__/theme-usage.test.js`:

```js
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');

function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

// Old blue palette that must be fully replaced by theme tokens.
const FORBIDDEN = ['#2563eb', '#eff6ff', '#bfdbfe', '#f0f4ff', '#dbeafe'];

describe('theme usage', () => {
  const files = walk(SRC).filter(f => !f.endsWith(`${path.sep}theme.js`));

  test.each(files)('%s contains no legacy blue palette', file => {
    const src = fs.readFileSync(file, 'utf8');
    for (const hex of FORBIDDEN) {
      expect(src).not.toContain(hex);
    }
  });

  test('all screens import the theme', () => {
    const screens = walk(path.join(SRC, 'screens'));
    for (const f of screens) {
      expect(fs.readFileSync(f, 'utf8')).toMatch(/from '\.\.\/theme'/);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/theme-usage.test.js`
Expected: FAIL — every screen still contains `#2563eb`

- [ ] **Step 3: Replace colors in every file**

In each of the 5 files, add the import (adjust path for `components/`):

```js
import {colors, shadow} from '../theme';
```

Then apply this exact replacement map to string literals in the `StyleSheet.create` blocks AND inline JSX colors (ActivityIndicator `color`, Leaflet HTML strings):

| Old literal | New expression |
|---|---|
| `'#2563eb'` | `colors.primary` |
| `'#eff6ff'` | `colors.primaryTintBg` |
| `'#bfdbfe'` | `colors.primaryTintBorder` |
| `'#f0f4ff'` | `colors.primaryTintBg` |
| `'#dbeafe'` | `colors.primaryTintBg` |
| `'#f0f2f5'` | `colors.background` |
| `'#fff'` / `'#ffffff'` (backgrounds/text on primary) | `colors.white` |
| `'#1a1a2e'` | `colors.text` |
| `'#666'` | `colors.textSecondary` |
| `'#888'` | `colors.textMuted` |
| `'#ddd'` | `colors.border` |
| `'#eee'` | `colors.borderLight` |
| `'#fafafa'` | `colors.inputBg` |
| `'#c0392b'` | `colors.danger` |
| `'#e74c3c'` | `colors.dangerBright` |
| `'#f39c12'` | `colors.warning` |
| `'#2ecc71'` | `colors.success` |
| `'#dcfce7'` | `colors.successBg` |
| `'#166534'` | `colors.successText` |
| `'#fef9c3'` | `colors.manualBg` |
| `'#854d0e'` | `colors.manualText` |
| `'#7c3aed'` | `colors.overfill` |

Replace each duplicated 5-line shadow block (`shadowColor/shadowOffset/shadowOpacity/shadowRadius/elevation` with opacity 0.06) with `...shadow.card`. Leave the three non-0.06 shadows (LoginScreen `langButton` 0.08, `form` 0.08, `langCard` 0.15) as-is but still swap their `shadowColor: '#000'`… no — `shadowColor: '#000'` may stay literal; only palette colors from the table are in scope.

Specific notes per file:

**`RouteListScreen.js`** — in `buildMiniMapHTML` the HTML template contains `'#2563eb'` twice (circleMarker fillColor and polyline). These are inside a template string; interpolate the token instead:

```js
fillColor: '${i === 0 ? colors.primary : colors.dangerBright}',
```

```js
L.polyline([${polylinePoints}],{color:'${colors.primary}',weight:2,opacity:0.8}).addTo(map);
```

Also `ActivityIndicator ... color="#2563eb"` → `color={colors.primary}`.

**`RouteOverviewScreen.js`** — `buildLeafletHTML` similarly: divIcon `background:${i === 0 ? colors.primary : colors.dangerBright}` and `L.polyline([...], {color: '${colors.primary}', ...})`. NOTE: `buildLeafletHTML` and `openNavigation` are module-level functions — the `import {colors, shadow} from '../theme';` at the top of the file covers them.

**`LoginScreen.js`** — `changeLink`, `langCheck`, `scanConfigText`, `button` bg, `inputLocked` bg, `scanConfigButton` bg/border, `langOptionActive` bg per the table. Grey tones `#374151`, `#555`, `#444`, `#e5e7eb`, `#ccc` may remain literal (not part of this pass).

**`ActiveRouteScreen.js`** — all table hits including `progressFill`, `navIcon`, `navHint`, `manualButton` border/text, `modalConfirm`, `fillStepActive`, `submitButton`, `doneButton`, and the fill-bar ternary colors (`overfill/dangerBright/warning/success`).

**`OfflineBanner.js`** — `#c0392b` → `colors.danger` (import path `'../theme'`).

- [ ] **Step 4: Run tests and lint**

Run: `npx jest && npx eslint App.js src __tests__`
Expected: all PASS, including the untouched `e2e-testids.test.js`

- [ ] **Step 5: Commit**

```bash
git add src/ __tests__/theme-usage.test.js
git commit -m "refactor(theme): replace hardcoded colors with theme tokens, rebrand to Coltivo green

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 3: Native branding — app name and launcher icon

**Files:**
- Modify: `android/app/src/main/res/values/strings.xml`, `app.json`, all 7 files in `src/locales/`
- Create: `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`, `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml`, `android/app/src/main/res/values/ic_launcher_background.xml`, `android/app/src/main/res/drawable/ic_launcher_foreground.xml`
- Test: `__tests__/branding.test.js`

**Interfaces:**
- Consumes: nothing from earlier tasks (icon background duplicates `#1e7e34` in XML — Android resources cannot import JS).
- Produces: app label "Coltivo Driver" everywhere; adaptive launcher icon (API 26+; the existing RN-default PNGs in `mipmap-*dpi/` remain as fallback for API 24–25 — do not delete them).

- [ ] **Step 1: Write the failing test**

Create `__tests__/branding.test.js`:

```js
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

describe('Coltivo branding', () => {
  test('native app name is Coltivo Driver', () => {
    expect(read('android/app/src/main/res/values/strings.xml')).toContain(
      '<string name="app_name">Coltivo Driver</string>',
    );
    expect(JSON.parse(read('app.json')).displayName).toBe('Coltivo Driver');
  });

  test('app_title is Coltivo Driver in every locale', () => {
    for (const code of ['en', 'de', 'pl', 'tr', 'hu', 'ro', 'cs']) {
      const messages = JSON.parse(read(`src/locales/${code}.json`));
      expect(messages.app_title).toBe('Coltivo Driver');
    }
  });

  test('adaptive launcher icon exists with brand background', () => {
    expect(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')).toContain(
      '@drawable/ic_launcher_foreground',
    );
    expect(read('android/app/src/main/res/values/ic_launcher_background.xml')).toContain('#1e7e34');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/branding.test.js`
Expected: FAIL — strings.xml still says `DriverApp`

- [ ] **Step 3: Apply naming changes**

`android/app/src/main/res/values/strings.xml`:

```xml
<resources>
    <string name="app_name">Coltivo Driver</string>
</resources>
```

`app.json` (keep `name` — it is the JS module registration name used by `MainActivity`, changing it breaks the native bridge):

```json
{
  "name": "DriverApp",
  "displayName": "Coltivo Driver"
}
```

In each of the 7 files `src/locales/{en,de,pl,tr,hu,ro,cs}.json`, set (brand name, not translated):

```json
"app_title": "Coltivo Driver",
```

- [ ] **Step 4: Create the adaptive icon**

Create `android/app/src/main/res/values/ic_launcher_background.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#1e7e34</color>
</resources>
```

Create `android/app/src/main/res/drawable/ic_launcher_foreground.xml` (a bold white "C" drawn as an open ring, centered in the 108 dp adaptive-icon viewport, within the 66 dp safe zone):

```xml
<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- Open ring forming a "C" -->
    <path
        android:pathData="M 70,36 A 24,24 0 1 0 70,72"
        android:strokeColor="#FFFFFF"
        android:strokeWidth="11"
        android:strokeLineCap="round"
        android:fillColor="#00000000"/>
</vector>
```

Create `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
    <monochrome android:drawable="@drawable/ic_launcher_foreground"/>
</adaptive-icon>
```

Create `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml` with the identical content:

```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
    <monochrome android:drawable="@drawable/ic_launcher_foreground"/>
</adaptive-icon>
```

- [ ] **Step 5: Run tests**

Run: `npx jest`
Expected: PASS (branding + all previous suites)

- [ ] **Step 6: Commit**

```bash
git add android/app/src/main/res app.json src/locales __tests__/branding.test.js
git commit -m "feat(branding): rename app to Coltivo Driver, add green adaptive launcher icon

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 4: SafeArea / Edge-to-Edge

**Files:**
- Modify: `App.js`, `src/screens/LoginScreen.js`, `src/screens/RouteListScreen.js`, `src/screens/RouteOverviewScreen.js`, `src/screens/ActiveRouteScreen.js`
- Test: `__tests__/safearea.test.js`

**Interfaces:**
- Consumes: `react-native-safe-area-context` 4.x (already in package.json).
- Produces: `SafeAreaProvider` wraps the navigator; every headerless screen root is a `SafeAreaView` from `react-native-safe-area-context`; header screens pad the bottom edge. Native-stack headers (RouteOverview/ActiveRoute) already handle the top inset natively — do NOT add a top edge there or content double-pads.

- [ ] **Step 1: Write the failing test**

Create `__tests__/safearea.test.js`:

```js
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

describe('edge-to-edge safe areas', () => {
  test('App wraps navigation in SafeAreaProvider', () => {
    const src = read('App.js');
    expect(src).toContain("from 'react-native-safe-area-context'");
    expect(src).toContain('<SafeAreaProvider>');
  });

  test.each([
    'src/screens/LoginScreen.js',
    'src/screens/RouteListScreen.js',
    'src/screens/RouteOverviewScreen.js',
    'src/screens/ActiveRouteScreen.js',
  ])('%s uses safe-area-context', file => {
    expect(read(file)).toContain("from 'react-native-safe-area-context'");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/safearea.test.js`
Expected: FAIL — no file imports safe-area-context

- [ ] **Step 3: Wire up App.js**

In `App.js`, add the import and wrap the container:

```js
import {SafeAreaProvider} from 'react-native-safe-area-context';
```

```jsx
return (
  <SafeAreaProvider>
    <NavigationContainer ref={navigationRef}>
      {/* ...existing Stack.Navigator unchanged... */}
    </NavigationContainer>
  </SafeAreaProvider>
);
```

- [ ] **Step 4: Update headerless screens (Login, RouteList)**

`LoginScreen.js` — import and wrap the root:

```js
import {SafeAreaView} from 'react-native-safe-area-context';
```

```jsx
return (
  <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* ...unchanged... */}
    </KeyboardAvoidingView>
  </SafeAreaView>
);
```

Inside the config-QR `<Modal>`, change the wrapper `<View style={styles.flex}>` to `<SafeAreaView style={styles.flex} edges={['top', 'bottom']}>` (camera stays `StyleSheet.absoluteFill` behind it; the bottom overlay then clears the nav bar).

`RouteListScreen.js` — same import; change the root `<View style={styles.container}>` … `</View>` to:

```jsx
<SafeAreaView style={styles.container} edges={['top', 'bottom']}>
  {/* ...unchanged children... */}
</SafeAreaView>
```

- [ ] **Step 5: Update header screens (RouteOverview, ActiveRoute) — bottom edge only**

`RouteOverviewScreen.js`:

```js
import {SafeAreaView} from 'react-native-safe-area-context';
```

Root `<View style={styles.container}>` → `<SafeAreaView style={styles.container} edges={['bottom']}>` (footer "Start Route" button clears the gesture bar).

`ActiveRouteScreen.js`:

```js
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
```

Add inside the component body (top, with the other hooks — it must be called unconditionally before the early returns):

```js
const insets = useSafeAreaInsets();
```

Three render paths:
1. Main path: root `<View style={styles.container}>` → `<SafeAreaView style={styles.container} edges={['bottom']}>`.
2. `!currentBin` path: `<View style={styles.centered}>` → `<SafeAreaView style={styles.centered} edges={['bottom']}>`.
3. Camera path (`scanning`): keep the plain `<View style={styles.cameraContainer}>` (camera should be full-bleed) but position the overlays with insets:

```jsx
<TouchableOpacity
  style={[styles.cancelScan, {top: insets.top + 12}]}
  onPress={() => setScanning(false)}>
```

```jsx
<View style={[styles.scanOverlay, {bottom: insets.bottom + 40}]}>
```

And in styles, remove the now-overridden constants: `cancelScan` drop `top: 50`, `scanOverlay` drop `bottom: 60` (keep the rest of each style).

- [ ] **Step 6: Run tests and lint**

Run: `npx jest && npx eslint App.js src __tests__`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add App.js src/screens __tests__/safearea.test.js
git commit -m "fix(android): add SafeArea handling for Android 15 edge-to-edge

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 5: Route-progress persistence service (TDD)

**Files:**
- Create: `src/services/routeProgress.js`, `jest.setup.js`
- Modify: `package.json` (jest config)
- Test: `__tests__/routeProgress.test.js`

**Interfaces:**
- Consumes: AsyncStorage.
- Produces: `saveRouteProgress(routeId: string, index: number): Promise<void>`, `loadRouteProgress(routeId: string): Promise<number|null>`, `clearRouteProgress(routeId: string): Promise<void>`. Storage key format: `` `route_progress_${routeId}` ``. Task 6 imports these three functions.

- [ ] **Step 1: Add the AsyncStorage jest mock**

Create `jest.setup.js` in the repo root:

```js
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
```

In `package.json`, extend the jest block:

```json
"jest": {
  "preset": "react-native",
  "setupFiles": ["./jest.setup.js"]
}
```

- [ ] **Step 2: Write the failing test**

Create `__tests__/routeProgress.test.js`:

```js
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  saveRouteProgress,
  loadRouteProgress,
  clearRouteProgress,
} from '../src/services/routeProgress';

beforeEach(() => AsyncStorage.clear());

describe('routeProgress service', () => {
  test('save then load returns the index', async () => {
    await saveRouteProgress('abc123', 4);
    expect(await loadRouteProgress('abc123')).toBe(4);
  });

  test('load returns null when nothing saved', async () => {
    expect(await loadRouteProgress('missing')).toBeNull();
  });

  test('load returns null for corrupted values', async () => {
    await AsyncStorage.setItem('route_progress_bad', 'not-a-number');
    expect(await loadRouteProgress('bad')).toBeNull();
  });

  test('clear removes the entry', async () => {
    await saveRouteProgress('abc123', 2);
    await clearRouteProgress('abc123');
    expect(await loadRouteProgress('abc123')).toBeNull();
  });

  test('progress is stored per route', async () => {
    await saveRouteProgress('r1', 1);
    await saveRouteProgress('r2', 7);
    expect(await loadRouteProgress('r1')).toBe(1);
    expect(await loadRouteProgress('r2')).toBe(7);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx jest __tests__/routeProgress.test.js`
Expected: FAIL with `Cannot find module '../src/services/routeProgress'`

- [ ] **Step 4: Write the implementation**

Create `src/services/routeProgress.js`:

```js
import AsyncStorage from '@react-native-async-storage/async-storage';

// Persists the current bin index of an active route so a killed app
// (camera pressure, accidental back) resumes where the driver left off.
const keyFor = routeId => `route_progress_${routeId}`;

export async function saveRouteProgress(routeId, index) {
  try {
    await AsyncStorage.setItem(keyFor(routeId), String(index));
  } catch {
    // best-effort — losing progress persistence must never break collection
  }
}

export async function loadRouteProgress(routeId) {
  try {
    const raw = await AsyncStorage.getItem(keyFor(routeId));
    if (raw == null) {
      return null;
    }
    const index = Number(raw);
    return Number.isInteger(index) && index >= 0 ? index : null;
  } catch {
    return null;
  }
}

export async function clearRouteProgress(routeId) {
  try {
    await AsyncStorage.removeItem(keyFor(routeId));
  } catch {
    // ignore
  }
}
```

- [ ] **Step 5: Run the full suite (setupFiles change affects every test)**

Run: `npx jest`
Expected: PASS — routeProgress suite green, existing suites unaffected

- [ ] **Step 6: Commit**

```bash
git add src/services/routeProgress.js jest.setup.js package.json __tests__/routeProgress.test.js
git commit -m "feat(route): add per-route progress persistence service

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 6: Wire persistence + leave guard into ActiveRouteScreen (+ i18n keys)

**Files:**
- Modify: `src/screens/ActiveRouteScreen.js`, all 7 files in `src/locales/`
- Test: `__tests__/active-route-guard.test.js`

**Interfaces:**
- Consumes: `saveRouteProgress`, `loadRouteProgress`, `clearRouteProgress` (Task 5).
- Produces: new i18n keys `leave_route_title`, `leave_route_msg`, `stay`, `leave` in all 7 locales (98 → 102 keys). `advanceToNext` becomes progress-aware; `beforeRemove` guard added.

- [ ] **Step 1: Write the failing test**

Create `__tests__/active-route-guard.test.js`:

```js
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

const LOCALES = ['en', 'de', 'pl', 'tr', 'hu', 'ro', 'cs'];
const NEW_KEYS = ['leave_route_title', 'leave_route_msg', 'stay', 'leave'];

describe('active route progress & leave guard', () => {
  const src = read('src/screens/ActiveRouteScreen.js');

  test('uses the routeProgress service', () => {
    expect(src).toContain("from '../services/routeProgress'");
    expect(src).toContain('saveRouteProgress');
    expect(src).toContain('loadRouteProgress');
    expect(src).toContain('clearRouteProgress');
  });

  test('guards against accidental back navigation', () => {
    expect(src).toContain("'beforeRemove'");
  });

  test('leave-guard keys exist in every locale', () => {
    for (const code of LOCALES) {
      const messages = JSON.parse(read(`src/locales/${code}.json`));
      for (const key of NEW_KEYS) {
        expect(messages[key]).toBeTruthy();
      }
    }
  });

  test('all locales stay key-synchronized', () => {
    const enKeys = Object.keys(JSON.parse(read('src/locales/en.json'))).sort();
    for (const code of LOCALES.slice(1)) {
      const keys = Object.keys(JSON.parse(read(`src/locales/${code}.json`))).sort();
      expect(keys).toEqual(enKeys);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/active-route-guard.test.js`
Expected: FAIL — no routeProgress import yet

- [ ] **Step 3: Add the i18n keys to all 7 locales**

Append to each locale file (exact translations below — insert before the closing `}` with correct JSON commas):

`en.json`:
```json
"leave_route_title": "Leave route?",
"leave_route_msg": "Your progress is saved — you can continue this route later.",
"stay": "Stay",
"leave": "Leave"
```

`de.json`:
```json
"leave_route_title": "Route verlassen?",
"leave_route_msg": "Dein Fortschritt ist gespeichert — du kannst diese Route später fortsetzen.",
"stay": "Bleiben",
"leave": "Verlassen"
```

`pl.json`:
```json
"leave_route_title": "Opuścić trasę?",
"leave_route_msg": "Postęp został zapisany — możesz kontynuować tę trasę później.",
"stay": "Zostań",
"leave": "Opuść"
```

`tr.json`:
```json
"leave_route_title": "Rotadan çıkılsın mı?",
"leave_route_msg": "İlerlemeniz kaydedildi — bu rotaya daha sonra devam edebilirsiniz.",
"stay": "Kal",
"leave": "Çık"
```

`hu.json`:
```json
"leave_route_title": "Elhagyod az útvonalat?",
"leave_route_msg": "A haladásod mentve van — később folytathatod ezt az útvonalat.",
"stay": "Maradok",
"leave": "Kilépés"
```

`ro.json`:
```json
"leave_route_title": "Părăsești ruta?",
"leave_route_msg": "Progresul este salvat — poți continua această rută mai târziu.",
"stay": "Rămâi",
"leave": "Părăsește"
```

`cs.json`:
```json
"leave_route_title": "Opustit trasu?",
"leave_route_msg": "Postup je uložen — v trase můžete pokračovat později.",
"stay": "Zůstat",
"leave": "Opustit"
```

- [ ] **Step 4: Wire persistence into ActiveRouteScreen.js**

Add import:

```js
import {
  saveRouteProgress,
  loadRouteProgress,
  clearRouteProgress,
} from '../services/routeProgress';
```

Add a ref next to the existing state (top of component):

```js
const allowLeaveRef = useRef(false);
```

(`useRef` is already imported.)

Restore progress on mount — add after the existing NetInfo effect:

```js
// Restore saved progress if the app was killed or the driver backed out.
useEffect(() => {
  loadRouteProgress(route._id).then(saved => {
    if (saved != null && saved > 0 && saved < bins.length) {
      setCurrentIndex(saved);
    }
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);
```

Persist on change — add directly below:

```js
useEffect(() => {
  if (currentIndex > 0) {
    saveRouteProgress(route._id, currentIndex);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [currentIndex]);
```

Leave guard — add below that:

```js
// Confirm before leaving mid-route (header back button / hardware back).
useEffect(() => {
  const unsubscribe = navigation.addListener('beforeRemove', e => {
    if (allowLeaveRef.current) {
      return;
    }
    e.preventDefault();
    Alert.alert(t('leave_route_title'), t('leave_route_msg'), [
      {text: t('stay'), style: 'cancel'},
      {
        text: t('leave'),
        style: 'destructive',
        onPress: () => navigation.dispatch(e.data.action),
      },
    ]);
  });
  return unsubscribe;
}, [navigation, t]);
```

Route completion — in `advanceToNext()`, replace the `else` branch:

```js
} else {
  clearRouteProgress(route._id);
  allowLeaveRef.current = true;
  Alert.alert(t('route_complete'), t('all_bins_collected'), [
    {text: t('done'), onPress: () => navigation.navigate('RouteList')},
  ]);
}
```

Also in the `!currentBin` early-return (empty route), the "Back to Routes" button must bypass the guard:

```jsx
<TouchableOpacity
  style={styles.doneButton}
  onPress={() => {
    allowLeaveRef.current = true;
    navigation.navigate('RouteList');
  }}>
```

- [ ] **Step 5: Run tests and lint**

Run: `npx jest && npx eslint App.js src __tests__`
Expected: PASS (including the locale-sync test across all 7 files)

- [ ] **Step 6: Commit**

```bash
git add src/screens/ActiveRouteScreen.js src/locales __tests__/active-route-guard.test.js
git commit -m "feat(route): persist bin progress and guard against accidental exit

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 7: GPS fallback — send nothing instead of (0, 0)

**Files:**
- Modify: `src/screens/ActiveRouteScreen.js`
- Test: `__tests__/active-route-guard.test.js` (extend)

**Interfaces:**
- Consumes: existing `getCurrentLocation()` / `handleSubmit()` in the same file.
- Produces: `getCurrentLocation(): Promise<{lat: number, lng: number} | null>`; the payload omits `location` entirely when unavailable (backend treats a missing field as "no fix" — `(0,0)` would poison analytics).

- [ ] **Step 1: Extend the test**

Add to the `describe` block in `__tests__/active-route-guard.test.js`:

```js
test('never sends Null Island coordinates', () => {
  expect(src).not.toContain('{lat: 0, lng: 0}');
  expect(src).toContain('resolve(null)');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/active-route-guard.test.js`
Expected: FAIL — `{lat: 0, lng: 0}` still present

- [ ] **Step 3: Fix getCurrentLocation and the payload**

In `getCurrentLocation()` replace both fallbacks:

```js
async function getCurrentLocation() {
  const hasLocation = await ensureLocationPermission();
  if (!hasLocation) {
    return null;
  }
  return new Promise(resolve => {
    Geolocation.getCurrentPosition(
      pos => resolve({lat: pos.coords.latitude, lng: pos.coords.longitude}),
      () => resolve(null),
      {enableHighAccuracy: true, timeout: 8000, maximumAge: 10000},
    );
  });
}
```

In `handleSubmit()`, change the payload construction — remove `location` from the object literal and add it conditionally:

```js
const payload = {
  bin: currentBin.bin?._id ?? currentBin._id ?? currentBin.bin,
  route: route._id,
  driver: user._id,
  fillPercentage: overfill ? overfillPercentage : fillPercentage,
  notes: combinedNotes,
  qrCodeScanned: qrScanned,
};
if (location) {
  payload.location = location;
}
```

- [ ] **Step 4: Run tests**

Run: `npx jest`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/screens/ActiveRouteScreen.js __tests__/active-route-guard.test.js
git commit -m "fix(gps): omit location instead of sending (0,0) when no fix available

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 8: Toast component — replace success alerts

**Files:**
- Create: `src/components/Toast.js`
- Modify: `src/screens/ActiveRouteScreen.js`, `.maestro/helpers/collect-bin.yaml`, `.maestro/flows/02-happy-path.yaml`
- Test: `__tests__/toast.test.js`

**Interfaces:**
- Consumes: `colors, radii, spacing, shadow` from Task 1's theme.
- Produces: `<Toast message={string|null} onHide={() => void} />` — renders nothing when `message` is null; fades in, auto-hides after 2200 ms, then calls `onHide`. Confirmation/error `Alert`s stay (skip, route-complete, wrong QR, validation) — only the three fire-and-forget success alerts become toasts.

- [ ] **Step 1: Write the failing test**

Create `__tests__/toast.test.js`:

```js
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

describe('toast notifications', () => {
  test('Toast component exists and auto-hides', () => {
    const src = read('src/components/Toast.js');
    expect(src).toContain('setTimeout');
    expect(src).toContain('onHide');
  });

  test('ActiveRouteScreen uses toasts for success feedback', () => {
    const src = read('src/screens/ActiveRouteScreen.js');
    expect(src).toContain("from '../components/Toast'");
    // The three success alerts are gone:
    expect(src).not.toMatch(/Alert\.alert\(t\('submitted'\)/);
    expect(src).not.toMatch(/Alert\.alert\(t\('saved_offline'\)/);
    expect(src).not.toMatch(/Alert\.alert\(t\('qr_verified'\)/);
    // Confirmation dialogs remain:
    expect(src).toMatch(/Alert\.alert\(t\('skip_bin'\)/);
    expect(src).toMatch(/Alert\.alert\(t\('route_complete'\)/);
  });

  test('Maestro no longer dismisses a Submitted alert', () => {
    expect(read('.maestro/helpers/collect-bin.yaml')).not.toContain('"OK"');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/toast.test.js`
Expected: FAIL — `src/components/Toast.js` does not exist

- [ ] **Step 3: Create the Toast component**

Create `src/components/Toast.js`:

```js
import React, {useEffect, useRef} from 'react';
import {Animated, StyleSheet, Text} from 'react-native';
import {colors, radii, spacing, shadow} from '../theme';

// Non-blocking feedback banner. Renders nothing without a message; fades in,
// waits `duration` ms, fades out, then reports back via onHide.
export default function Toast({message, onHide, duration = 2200}) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) {
      return;
    }
    opacity.setValue(0);
    Animated.timing(opacity, {toValue: 1, duration: 180, useNativeDriver: true}).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, {toValue: 0, duration: 180, useNativeDriver: true}).start(
        () => onHide(),
      );
    }, duration);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message]);

  if (!message) {
    return null;
  }

  return (
    <Animated.View style={[styles.toast, {opacity}]} pointerEvents="none">
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: spacing.xl,
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.text,
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    ...shadow.card,
    zIndex: 10,
  },
  text: {
    color: colors.white,
    fontWeight: '600',
    fontSize: 15,
    textAlign: 'center',
  },
});
```

- [ ] **Step 4: Use it in ActiveRouteScreen.js**

Add import and state:

```js
import Toast from '../components/Toast';
```

```js
const [toast, setToast] = useState(null);
```

Replace the three success alerts:

1. QR scan success (in the `useBarcodeScanner` callback):
```js
if (code === expected) {
  setQrScanned(true);
  setScanning(false);
  setToast(t('bin_scanned_ok'));
}
```
(Keep the wrong-QR `Alert.alert` unchanged. Add `t` to the `useCallback` dependency array: `[scanning, currentBin, t]`.)

2. In `handleSubmit()` — the online branch:
```js
await api.post('/collections/add', payload);
setToast(t('collection_recorded'));
```
the offline branch:
```js
const count = await addToQueue(payload);
setQueueCount(count);
setToast(t('queued_msg', {count}));
```
and the catch branch:
```js
const count = await addToQueue(payload);
setQueueCount(count);
setToast(t('server_error_msg', {count}));
advanceToNext();
```

Render the toast just before the closing tag of the main return's root `SafeAreaView` (after `</ScrollView>`):

```jsx
  </ScrollView>
  <Toast message={toast} onHide={() => setToast(null)} />
</SafeAreaView>
```

- [ ] **Step 5: Update the Maestro flows**

`.maestro/helpers/collect-bin.yaml` — delete the trailing dismissal block (the comment lines and the `tapOn: text: "OK"` step), so the file ends after:

```yaml
# Pick a fill level (50%) and submit this bin.
- tapOn:
    id: "fill-50"
- tapOn:
    id: "bin-submit"

# Submission feedback is a self-dismissing toast — nothing to tap.
```

`.maestro/flows/02-happy-path.yaml` — replace the stale comment block above the `repeat` step with:

```yaml
# Collect bins until the completion dialog shows up.
# Per-bin feedback is a self-dismissing toast, so no alert handling is
# needed; the final bin triggers the native "Route Complete" dialog,
# which exits the loop; "Done" is tapped afterward.
```

(The `repeat`/`tapOn: "Done"` steps themselves stay unchanged.)

- [ ] **Step 6: Run tests and lint**

Run: `npx jest && npx eslint App.js src __tests__`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/components/Toast.js src/screens/ActiveRouteScreen.js .maestro __tests__/toast.test.js
git commit -m "feat(ux): replace per-bin success alerts with self-dismissing toasts

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 9: 48 dp touch targets

**Files:**
- Modify: `src/screens/ActiveRouteScreen.js`, `src/screens/RouteOverviewScreen.js`
- Test: `__tests__/touch-targets.test.js`

**Interfaces:**
- Consumes: `touch` from Task 1's theme (`touch.minTarget === 48`).
- Produces: fill-step buttons and nav buttons meet the Material 48 dp minimum (drivers wear gloves).

- [ ] **Step 1: Write the failing test**

Create `__tests__/touch-targets.test.js`:

```js
const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

describe('48dp touch targets', () => {
  test('fill-step buttons use the minimum touch target', () => {
    const src = read('src/screens/ActiveRouteScreen.js');
    expect(src).toMatch(/fillStep:\s*\{[^}]*minHeight:\s*touch\.minTarget/s);
    expect(src).toMatch(/fillStep:\s*\{[^}]*minWidth:\s*touch\.minTarget/s);
  });

  test('nav buttons are at least 44dp with hitSlop', () => {
    const overview = read('src/screens/RouteOverviewScreen.js');
    expect(overview).toContain('hitSlop');
    const active = read('src/screens/ActiveRouteScreen.js');
    expect(active).toMatch(/navIcon:\s*\{[^}]*width:\s*44/s);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/touch-targets.test.js`
Expected: FAIL — fillStep has no minHeight

- [ ] **Step 3: Enlarge the targets**

`ActiveRouteScreen.js` — extend the theme import to include `touch`:

```js
import {colors, shadow, touch} from '../theme';
```

Update styles:

```js
fillStep: {
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 6,
  minWidth: touch.minTarget,
  minHeight: touch.minTarget,
  justifyContent: 'center',
  alignItems: 'center',
  backgroundColor: colors.inputBg,
},
```

```js
fillStepText: {fontSize: 15, color: '#333'},
```

```js
navIcon: {
  width: 44,
  height: 44,
  borderRadius: 22,
  backgroundColor: colors.primary,
  justifyContent: 'center',
  alignItems: 'center',
  marginLeft: 12,
},
```

`RouteOverviewScreen.js` — enlarge `navBtn` and add hitSlop to its TouchableOpacity:

```js
navBtn: {
  width: 44,
  height: 44,
  borderRadius: 22,
  backgroundColor: colors.primary,
  justifyContent: 'center',
  alignItems: 'center',
  marginLeft: 10,
},
```

```jsx
<TouchableOpacity
  style={styles.navBtn}
  hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
  onPress={() => openNavigation(bin)}>
```

- [ ] **Step 4: Run the full suite and lint**

Run: `npx jest && npx eslint App.js src __tests__`
Expected: PASS — including `e2e-testids.test.js` (`` testID={`fill-${step}`} `` untouched)

- [ ] **Step 5: Commit**

```bash
git add src/screens __tests__/touch-targets.test.js
git commit -m "feat(ux): enlarge fill-step and nav buttons to 44-48dp touch targets

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Final verification (after Task 9)

- [ ] Run: `npx jest` → all suites PASS
- [ ] Run: `npx eslint App.js src __tests__` → clean
- [ ] Run: `grep -rn "#2563eb" src/ App.js` → no matches
- [ ] Run: `node -e "for (const c of ['en','de','pl','tr','hu','ro','cs']) console.log(c, Object.keys(require('./src/locales/'+c+'.json')).length)"` → every locale prints 102
- [ ] Run: `graphify update .` (per project CLAUDE.md, keeps the knowledge graph current)
