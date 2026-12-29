# StudyForge (Trululu)

A personal academic workspace for Sri Lankan GCE A/L 2028 Physical Science (`Pure Mathematics`, `Applied Mathematics`, `Physics`, `Chemistry`). Track daily focus, syllabus coverage across school and tuition, spaced topic reviews, exams, planning, and honest study analytics — across both **Web** and **Android** on a single owner-only **Firebase Spark** backend.

Live web app: [studyforge-web-spyem6.web.app](https://studyforge-web-spyem6.web.app)

## Repository Layout

```text
src/                 React 19 + TypeScript + Vite web app (routes, analytics, curriculum .txt)
apps/android/        Flutter Android companion app ("trululu_studyforge")
shared/schema/       Canonical contract.json (v3, 27 record kinds) & parity_fixtures.json
design/              Stitch v1 & v2 HTML/image UI references
tests/               Vitest unit/parity tests, Firestore rules tests, Playwright E2E
scripts/             Guarded Firebase Hosting + rules deployment script
docs/                Structured documentation, ADRs, and llms.txt map
```

## Quick Start — Web

Requires **Node.js 22.12+**. Copy `.env.example` to `.env.local` and configure Firebase (see [docs/guides/firebase-and-deployment.md](docs/guides/firebase-and-deployment.md)).

```powershell
npm.cmd ci
npm.cmd run dev
```

Verification:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:rules   # Java 21; Firestore emulator
npm.cmd run test:e2e     # Java 21 + Chromium; Auth & Firestore emulators
```

## Quick Start — Android (Flutter)

See [apps/android/README.md](apps/android/README.md) and [docs/reference/mobile-app.md](docs/reference/mobile-app.md).

```powershell
Push-Location apps\android
flutter pub get
flutter analyze
flutter test
flutter run -d <pixel-device-id> --dart-define-from-file=dart_defines.local.json
```

Without `dart_defines.local.json`, Android runs in **Local only** offline mode using atomic JSON persistence with the four canonical A/L subjects and no fabricated study records.

## Documentation

Start at [docs/README.md](docs/README.md) (human index) or [docs/llms.txt](docs/llms.txt) (AI-agent map). Contributors and AI agents must also read [AGENTS.md](AGENTS.md) and [docs/VERSION_CONTROL.md](docs/VERSION_CONTROL.md).
