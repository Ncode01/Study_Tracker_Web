# Development & Testing

Local setup and verification workflows for both the **Web** app (`src/`) and the **Android** companion app (`apps/android/`).

## Prerequisites

- **Node.js 22.12+** (Web build, Vitest, ESLint, Prettier, Firebase CLI)
- **Java 21** (required only for `npm run test:rules` and `npm run test:e2e`, which run local Firebase emulators)
- **Chromium** (Playwright's bundled browser via `npx playwright install chromium`, or set `STUDYFORGE_CHROMIUM` to a system executable path)
- **Flutter SDK** (Dart `^3.14.3` — Android app only)

Use `npm.cmd` and `npx.cmd` on Windows PowerShell.

## Web Setup & Scripts

```powershell
npm.cmd ci
npm.cmd run dev        # Vite dev server on http://localhost:5173 (0.0.0.0)
```

Before running against a live project, copy `.env.example` to `.env.local` — see [Firebase setup & deployment](firebase-and-deployment.md). Do not run tests against production learner records.

| Command | Purpose |
| --- | --- |
| `npm.cmd run typecheck` | Strict TypeScript check (`tsc --noEmit`) |
| `npm.cmd run lint` | ESLint across `src` and `tests` |
| `npm.cmd run format` | Prettier formatting across `src` and `tests` |
| `npm.cmd test` | Vitest unit & schema-parity suite (30 files in `tests/*.test.ts`) |
| `npm.cmd run build` | TypeScript project build + Vite production bundle (`dist/`) |
| `npm.cmd run test:rules` | Firestore security rules tests (`tests/firestore.mjs`) on emulator (`demo-studyforge`, port `8180`) |
| `npm.cmd run test:e2e` | Playwright E2E suite (`tests/browser/run.mjs`) on Auth (`9099`) & Firestore (`8180`) emulators |

### Focused Playwright E2E Runs

```powershell
$env:INK_TEST_PATTERN = 'Academic Journey|offline timer'
# Optional: $env:PWDEBUG = '1'
npm.cmd run test:e2e
Remove-Item Env:INK_TEST_PATTERN -ErrorAction SilentlyContinue
```

Playwright writes disposable emulator screenshots to ignored `test-results/`. Set `STUDYFORGE_CHROMIUM` if Playwright's bundled Chromium is unavailable.

> Run `test:rules` and `test:e2e` **sequentially**, not in parallel — both bind the local Firestore emulator port (`8180`). Always inspect both the test summary and the outer Firebase CLI exit code.

## Android Setup & Checks

Run from `apps/android/`:

```powershell
flutter pub get
flutter analyze
flutter test
```

To run on a connected Pixel device with Firebase sync:

```powershell
flutter devices
flutter run -d <pixel-device-id> --dart-define-from-file=dart_defines.local.json
```

Omitting `--dart-define-from-file` runs Android in **Local only** offline mode (atomic JSON storage, zero fabricated study records). Never commit `dart_defines.local.json`.

## Cross-Platform Parity Checks

When modifying `shared/schema/contract.json`, `shared/schema/parity_fixtures.json`, or curriculum files (`journey-*.txt`):

1. Confirm `src/journey-*.txt` and `apps/android/assets/curriculum/journey-*.txt` have identical hashes.
2. Run Web parity tests: `npm.cmd test` (includes `tests/schema-parity.test.ts`).
3. Run Android parity tests: `Push-Location apps\android; flutter test`.

## Repository Workflow

Always work from a **single checkout** on a short-lived branch (`feat/*`, `fix/*`, `chore/*`) per [Version control](../VERSION_CONTROL.md). Do not pile up extra Git worktrees.
