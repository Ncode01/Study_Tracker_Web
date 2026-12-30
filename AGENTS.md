# StudyForge (Trululu) — Agent Guide

Personal academic workspace for Sri Lankan GCE A/L 2028 Physical Science (`Pure Mathematics`, `Applied Mathematics`, `Physics`, `Chemistry`), shipped as a React/TypeScript web app (`src/`) and a Flutter Android companion app (`apps/android/`) on one Firebase Spark backend.

## Commands

Run from repo root (use `npm.cmd` on Windows PowerShell):

- **Web checks:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`
- **Web deploy:** `npm run deploy -- studyforge-web-spyem6` (always deploy after completing web updates)
- **Firestore rules test:** `npm run test:rules` (requires Java 21; downloads emulator once)
- **Web E2E tests:** `npm run test:e2e` (requires Java 21 + Playwright Chromium or `STUDYFORGE_CHROMIUM`)
- **Android checks:** `Push-Location apps\android; flutter analyze; flutter test`
- **Android device run (Pixel):** `flutter run -d <pixel-device-id> --dart-define-from-file=dart_defines.local.json` (run from `apps/android/`)

## Boundaries

### Always
- Keep Firebase on **Spark** (no Cloud Functions, no paid runtime AI services).
- Follow [docs/VERSION_CONTROL.md](docs/VERSION_CONTROL.md) on every run: single checkout, short-lived branch (`feat/*`, `fix/*`, `chore/*`), small conventional commits, delete branch after merging to `main`.
- Keep `src/journey-*.txt` and `apps/android/assets/curriculum/journey-*.txt` **byte-for-byte identical**.
- Keep `shared/schema/contract.json` and `shared/schema/parity_fixtures.json` in sync whenever changing record schemas, and run both Vitest (`tests/schema-parity.test.ts`) and Flutter (`apps/android/test/models_parity_test.dart`).
- Use `Asia/Colombo` (`+05:30`) date boundaries and evidence-only accounting (planned work ≠ actual work; never fabricate study records).
- Update the relevant doc in `docs/` in the same commit when changing architecture, schema, curriculum, analytics, or setup commands.

### Ask First
- Modifying `firestore.rules` allowlists or changing Firebase project config.
- Deleting unmerged branches, adding paid dependencies, or altering historical/legacy record compatibility (`ai-olympiads` archive, backup v1/v2 import).

### Never
- Commit or print secrets or local env files (`.env.local`, `apps/android/dart_defines*.json`, `google-services.json`, passwords, service keys).
- Force-push `main` or test against production learner records.
- Invent study records, attendance, marks, or syllabus mastery.
- Add a separate IndexedDB demo database to the web app (web uses Firestore's persistent IndexedDB offline cache; only Android has a standalone local JSON offline mode).

## Documentation Map (Progressive Disclosure)

Read only the doc relevant to your current task — do not load the entire `docs/` tree:

| When working on... | Read |
| --- | --- |
| Overall docs index / machine map | [docs/README.md](docs/README.md) · [docs/llms.txt](docs/llms.txt) |
| Git branching, commits, tags, delivery | [docs/VERSION_CONTROL.md](docs/VERSION_CONTROL.md) |
| Local setup, emulators, Playwright, testing | [docs/guides/development.md](docs/guides/development.md) |
| Firebase project, `.env.local`, rules, Hosting deploy | [docs/guides/firebase-and-deployment.md](docs/guides/firebase-and-deployment.md) |
| Product principles & Web/Android features | [docs/reference/product-and-features.md](docs/reference/product-and-features.md) |
| System architecture, sync, backups, known limits | [docs/reference/architecture.md](docs/reference/architecture.md) |
| 27 record kinds, lifecycle, accounting, overlap rules | [docs/reference/data-model.md](docs/reference/data-model.md) |
| NIE A/L 2017 curriculum, Journey graph, weights | [docs/reference/curriculum-and-journey.md](docs/reference/curriculum-and-journey.md) |
| Notebook Intelligence, targets, Catch-up & Journal charts | [docs/reference/notebook-analytics.md](docs/reference/notebook-analytics.md) |
| Flutter Android app layout & conventions | [docs/reference/mobile-app.md](docs/reference/mobile-app.md) · [apps/android/AGENTS.md](apps/android/AGENTS.md) |
| Visual tokens & typography (Web + Android + Stitch) | [docs/reference/design-system.md](docs/reference/design-system.md) |
| *Why* core technical choices were made (ADRs) | [docs/adr/README.md](docs/adr/README.md) |
| Prioritized bugs, parity gaps & next engineering work | [docs/BACKLOG.md](docs/BACKLOG.md) |
