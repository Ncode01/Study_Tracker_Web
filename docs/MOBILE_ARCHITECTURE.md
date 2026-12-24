# StudyForge / Trululu — Mobile Architecture & Repo Layout

This repository houses both the existing StudyForge **web** workspace (React + Vite + TypeScript + Firebase Spark) and the native **Android** companion app built with **Flutter** (`apps/android/`), unified around a single canonical Firestore schema and the **Trululu** practical grid-paper design system.

## Repository Structure

```
/
├── src/, public/, tests/, scripts/     # Existing web workspace (unchanged scripts & deploy)
├── firestore.rules, firebase.json      # Shared owner-only Firebase Spark backend
├── shared/
│   └── schema/
│       ├── contract.json               # Canonical cross-platform contract (27 record kinds, enums, intervals)
│       └── parity_fixtures.json        # Synthetic test fixtures verified by BOTH Vitest & Flutter tests
├── design/
│   └── stitch/
│       ├── README.md                   # Index of all 9 Stitch screens & tokens
│       ├── screens/                    # Extracted HTML references from Stitch project 10751666947926904729
│       └── assets/                     # Extracted Flork ballpoint-pen doodle artwork
├── apps/
│   └── android/                        # Flutter Android app ("Trululu")
│       ├── assets/images/              # Flork doodle illustrations
│       ├── assets/curriculum/          # Bundled NIE A/L 2028 syllabus & prerequisite texts
│       ├── lib/
│       │   ├── theme/                  # TrululuColors (Light & Dark), typography, grid/paper/dashed widgets
│       │   ├── models/                 # 27-kind StudyRecord, ColomboTime, TopicIndex, LessonIndex, JourneyCatalog, ActiveTimerState
│       │   ├── data/                   # Firebase --dart-define config, Firestore single-listener repo, Local JSON repo, WorkspaceController
│       │   └── screens/                # All 9 Stitch screens (Sign In, Today, Studies, Topic Detail, Settings, Journey, Planner, Focus Timer, Notebook)
│       └── test/                       # Cross-platform parity tests & widget navigation tests
└── docs/MOBILE_ARCHITECTURE.md         # This document
```

## Shared Data Contract

- **Firestore collection:** `users/{uid}/records/{recordId}`
- **Accounts:** Owner-only email/password accounts (`nadula@studyforge.example`, `hesara@studyforge.example`)
- **Timezone:** `Asia/Colombo` (`+05:30`)
- **Record kinds:** All 27 kinds defined in `src/domain.ts` and validated by `shared/schema/contract.json`
- **Backup format:** JSON `version: 3` round-trips losslessly between web and Android
- **No fabricated study records:** Fresh local workspaces start strictly with the 4 canonical A/L 2028 subjects and an empty syllabus

## Running & Building Android

Pass Firebase config via `--dart-define` (never commit secrets):

```sh
cd apps/android
flutter pub get
flutter analyze
flutter test
flutter build apk --debug \
  --dart-define=FIREBASE_API_KEY=... \
  --dart-define=FIREBASE_AUTH_DOMAIN=... \
  --dart-define=FIREBASE_PROJECT_ID=... \
  --dart-define=FIREBASE_APP_ID=... \
  --dart-define=FIREBASE_MESSAGING_SENDER_ID=... \
  --dart-define=FIREBASE_NADULA_UID=... \
  --dart-define=FIREBASE_HESARA_UID=...
```

Without `--dart-define` Firebase values, the app still works in clearly labeled **Local only** offline mode using atomic JSON persistence and full JSON v3 backup import/export.
