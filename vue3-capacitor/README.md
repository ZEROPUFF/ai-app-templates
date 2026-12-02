# templates/vue3-capacitor — fixed Vue 3 + Capacitor app template

The one fixed, pre-verified template for AI-generated Android apps
(spec §5.3, §11.1–11.4, §13). Agents never scaffold an app from scratch;
they only write business code inside this structure.

## Usage (orchestrator)

For each build, the Python orchestrator:

1. Copies this whole directory to the build's working directory
   (orphan branch `build/<build_id>`, spec §12.2).
2. Rewrites the placeholders from `product.json`:
   - `capacitor.config.ts` → `appId` = `package_name`, `appName` = app name;
   - `android/app/build.gradle` → `applicationId`, and the Android
     package directory under `android/app/src/main/java/…` if the
     package name changes;
   - `index.html` / layout header title = `display_name`.
3. Runs the static-check chain (spec §13.1): `npm ci`,
   `npm run type-check`, `npm run lint`, `npm run build`, then tests.
4. The Developer agent adds pages/components/stores/repositories inside
   `src/` only. Business data goes exclusively through the Dexie
   data-access layer in `src/database/`; simple settings go through
   `src/utils/storage.ts` (Capacitor Preferences). Money is integer
   minor units (spec §5.5).

`android/` is part of the template (generated once by `cap add android`,
see below). Per-build, the cloud workflow runs `npm ci` → checks →
`npm run build` → `cap sync` → Gradle (spec §12.4). The synced web
assets under `android/app/src/main/assets/` are **not** kept in the
template; `cap sync` regenerates them.

## npm scripts contract (spec §11.1 — fixed, agents may not rename)

| Script | Command | Purpose |
|---|---|---|
| `dev` | `vite` | Local development |
| `build` | `vite build` | Vite production build |
| `type-check` | `vue-tsc --noEmit` | TypeScript check |
| `lint` | `eslint .` | ESLint (flat config) |
| `test` | `vitest run` | Vitest unit/component tests |
| `test:e2e` | `playwright test` | Playwright interaction tests |

Extra helpers (allowed, not part of the contract): `cap:sync`,
`cap:add:android`, `cap:open:android`.

## Structure (spec §11.2)

```text
src/
  api/         keyless public HTTPS API access only (spec §5.6)
  assets/
  components/  AppHeader.vue
  composables/ useLaunchCount.ts
  layouts/     DefaultLayout.vue
  router/      hash history (WebView-safe)
  stores/      Pinia (app shell store stub)
  styles/      variables.css (design tokens) + theme.css (Vant 4 theme mapping)
  utils/       logger, format (money/date), storage (Preferences)
  views/       HomeView.vue placeholder
  database/    Dexie data-access layer — the ONLY path to business data
  types/
  App.vue, main.ts
tests/unit/    Vitest + @vue/test-utils specs
tests/e2e/     Playwright spec (home page shell)
android/       Capacitor Android project (appId com.apkfactory.app)
capacitor.config.ts   appId/appName placeholders, webDir: dist
package-lock.json     committed lockfile (spec §11.1/§11.3) — required
```

## Dependencies vs the allowlist (config/security.yaml, spec §11.3)

App runtime dependencies — every one is on the §11.3 allowlist:

- npm list: `vue`, `vue-router`, `pinia`, `vant`, `dexie`, `dayjs`
- Capacitor plugins list: `@capacitor/app`, `@capacitor/preferences`
  (both actually used: back-button listener, settings storage).
  `@capacitor/network` / `@capacitor/filesystem` are allowlisted but
  **not** installed — add them only when a generated app uses them.

Capacitor platform essentials — not business dependencies and not in
the plugin allowlist, because without them Capacitor cannot exist at
all: `@capacitor/core` (runtime), `@capacitor/android` (the Android
platform package; `cap add android` refuses to run without it),
`@capacitor/cli` (devDependency, build tooling).

Build tooling (devDependencies) is not app code and is not governed by
the app allowlist: `vite`, `@vitejs/plugin-vue`, `typescript`,
`vue-tsc`, `eslint` (+ plugins), `vitest`, `@vue/test-utils`, `jsdom`,
`@playwright/test`, `@types/node`.

Locked baseline versions (from the committed `package-lock.json`):
vue 3.5.46, vite 6.4.6, typescript 5.9.3, vant 4.10.2, pinia 3.0.4,
vue-router 4.6.5, dexie 4.4.7, dayjs 1.11.23, @capacitor/* 7.6.11
(core/cli/android), @capacitor/app 7.1.2, @capacitor/preferences 7.0.4,
vitest 3.2.7, @playwright/test 1.65.2, eslint 9.39.5.

## Verification (actually run, 2026-12-02, Node v24.22.1 / npm 10.9.4)

Template directory:

```text
npm ci            PASS (359 packages, from the committed lockfile)
npm run type-check  PASS (vue-tsc, no errors)
npm run lint      PASS (eslint flat config, no findings)
npm run build     PASS (vite build → dist/, 323 modules)
npm run test      PASS (2 files, 3 tests: format utils + AppHeader mount)
```

Sample-app verification: the template was copied to `/tmp/calc-sample`,
a calculator page was added inside the template structure
(`src/composables/useCalculator.ts`, `src/views/CalculatorView.vue`,
one route, 2 unit tests), and the full chain re-ran green there:
`npm ci` / `type-check` / `lint` PASS, `npm run test` PASS
(3 files, 5 tests), `npm run build` PASS. The sample lives only in
`/tmp` and is not part of the template.

`test:e2e` is configured (`playwright.config.ts`, spec in
`tests/e2e/home.spec.ts`) but was **not** executed in this verification:
it needs a one-time `npx playwright install chromium` on the host
(spec §5.4). It is not part of the §13.1 static-check chain.

## Android status

`npx cap add android` **succeeded** (Capacitor CLI 7.6.11) after
installing `@capacitor/android`. The generated `android/` project is
kept in the template with `applicationId "com.apkfactory.app"` and no
build artifacts (no Gradle build was run; the copied web assets from
the initial sync were removed — `cap sync` regenerates them per
build). No JDK/Android SDK is needed on the orchestrator host; APKs
are built only in GitHub Actions (spec §5.4/§12.4).
