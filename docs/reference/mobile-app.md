# Mobile App (Android / Flutter)

The Android companion app (`trululu_studyforge`) lives in `apps/android/`, sharing the canonical v3 Firestore schema (`shared/schema/contract.json`) and NIE A/L 2017 curriculum data (`assets/curriculum/journey-*.txt`) with the web app.

## Directory Layout

```text
apps/android/
├── AGENTS.md                        # Scoped Android rules for AI agents
├── README.md                        # Quick-start & Pixel run instructions
├── pubspec.yaml                     # Dart ^3.14.3, Flutter, Firebase, notifications
├── assets/
│   ├── images/                      # Flork doodle illustrations (focus, study, wave)
│   └── curriculum/                  # Exact mirror of src/journey-*.txt (6 files)
├── lib/
│   ├── main.dart                    # Initializes notifications, Firebase (if configured), WorkspaceController
│   ├── data/
│   │   ├── firebase_config.dart     # Reads --dart-define / dart_defines.local.json
│   │   ├── record_repository.dart   # RecordRepository + FirestoreRecordRepository + LocalRecordRepository
│   │   ├── workspace_controller.dart# Central ChangeNotifier (cloud/local/signedOut, indexes, timer prefs)
│   │   └── class_notification_service.dart # Weekly Asia/Colombo post-class/school check-in notifications
│   ├── models/
│   │   ├── record_models.dart       # StudySchema (v3, 27 kinds), StudyRecord, BackupPayload
│   │   ├── al_logic.dart            # ColomboTime (+05:30), AlCalculations, TopicIndex, LessonIndex
│   │   ├── timer_models.dart        # FocusMode, TimerInterval, ActiveTimerState, FinishDraft
│   │   ├── journey_catalog.dart     # Off-isolate JourneyCatalog parser for bundled curriculum assets
│   │   └── curriculum_analytics.dart# CurriculumPeriods, CatchUpAnalytics, TodayPaceAnalytics, JournalRangeAnalytics
│   ├── screens/
│   │   ├── app_shell.dart           # 5-tab bottom nav, running timer dot, notification deep-linking
│   │   ├── sign_in_screen.dart      # Firebase sign-in or Local-only offline notebook entry
│   │   ├── today_screen.dart        # Daily summary, active focus card, pace/due work
│   │   ├── studies_screen.dart      # Lean 2-tab mobile Studies (Syllabus timeline, Classes)
│   │   ├── topic_detail_screen.dart # Topic learning state, notes, coverage, spaced review
│   │   ├── journey_screen.dart      # Interactive prerequisite/dependency map viewer
│   │   ├── focus_timer_screen.dart  # 3D-styled Focus timer with persisted intervals & finish draft
│   │   ├── planner_screen.dart      # PlannerWeekStrip + day/week planning shell
│   │   ├── planner_timeline.dart    # Drag-and-drop deduplicated hour-grid timeline + live red line
│   │   ├── notebook_screen.dart     # 6 tabs (journal, coverage, catchup, performance, revision, papers)
│   │   ├── class_checkin_sheet.dart # Attendance confirmation bottom sheet
│   │   └── settings_screen.dart     # Theme, sync/account, Backup v3 import/export, routine
│   └── theme/
│       ├── trululu_theme.dart       # TrululuColors (Light/Dark) & TrululuTypography
│       ├── paper_widgets.dart       # Layered paper-depth UI components
│       └── analytics_charts.dart    # Flat custom-painted charts (multi-line, stacked area, segment bar)
└── test/
    ├── models_parity_test.dart      # Contract v3 + parity_fixtures.json + ColomboTime + reviews
    ├── curriculum_analytics_test.dart # NIE 2017 periods, Chemistry Unit 1, CatchUpAnalytics invariants
    └── widget_test.dart             # Smoke tests (SignIn -> 5-tab nav, lean Studies, Exam cancel safety)
```

## Key Architectural Details

- **Cloud vs Local Repository:**
  - When `--dart-define-from-file=dart_defines.local.json` is supplied, `FirestoreRecordRepository` attaches one live listener to `users/{uid}/records` with `persistenceEnabled: true` and writes in batches of ≤400.
  - When omitted, `LocalRecordRepository` persists records to an atomic local JSON file initialized strictly with the 4 canonical A/L subjects and zero fabricated study history.
- **5-Tab Navigation (`app_shell.dart`):** `Today`, `Studies`, `Focus`, `Planner`, `Notebook`. Displays a live running-timer indicator dot and guards against accidentally replacing an active timer session.
- **Lean 2-Tab Studies (`studies_screen.dart`):** `Syllabus` (continuous vertical hierarchy timeline + exam scope editing) and `Classes` (school/tuition attendance tracking; school absences never trigger recovery nagging).
- **Notifications (`class_notification_service.dart`):** Uses `flutter_local_notifications` + `timezone` to schedule weekly `Asia/Colombo` attendance confirmation reminders 30 minutes before tuition start or 30 minutes before 6:30 AM school start, deep-linking straight to `ClassCheckInSheet`.
- **Off-isolate curriculum parsing:** `JourneyCatalog` parses bundled `.txt` assets in `dart:isolate` to avoid startup jank.
- **Timer persistence:** `ActiveTimerState` (including exact `TimerInterval` spans) and `FinishDraft` persist in `SharedPreferences` (`studyforge-active-timer`, `studyforge-finish-draft`).
- **Sharing & Backups:** JSON v3 backup export/import via `file_picker` and `share_plus` round-trips with Web.

## Build & Device Run

See [guides/development.md](../guides/development.md#android-setup--checks) and [apps/android/AGENTS.md](../../apps/android/AGENTS.md). Always run `flutter analyze`, `flutter test`, and verify on the connected Pixel device after Android edits.
