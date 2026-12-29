# Android App (`apps/android/`) — Agent Guide

Scoped rules for the Flutter companion app (`trululu_studyforge`). Inherit all repo-wide rules from root [AGENTS.md](../../AGENTS.md).

## Commands (run from `apps/android/`)

```powershell
flutter analyze
flutter test
flutter devices
flutter run -d <pixel-device-id> --dart-define-from-file=dart_defines.local.json
```

When finished with Android edits, run `flutter analyze`, `flutter test`, and launch the updated build on the connected Pixel device.

## Conventions & Guardrails

- **Secrets:** Never read, print, or commit `dart_defines.local.json` or any `google-services.json`. Firebase config is injected via `--dart-define-from-file=dart_defines.local.json` into `lib/data/firebase_config.dart`.
- **Two repository modes:**
  - **Cloud mode** (when Firebase defines are set): `FirestoreRecordRepository` — single live listener on `users/{uid}/records` with `persistenceEnabled: true`, batched writes capped at 400.
  - **Local mode** (when Firebase defines are omitted): `LocalRecordRepository` — atomic JSON file store starting with the 4 canonical A/L subjects and zero fabricated study records.
- **Schema parity:** All 27 record kinds in `lib/models/record_models.dart` must match `shared/schema/contract.json`. Any schema change must pass `test/models_parity_test.dart`.
- **Backward compatibility:** Optional Android extensions such as `lesson.caughtUpDates` (`Map<topicId, YYYY-MM-DD>`) must stay optional so `firestore.rules` and Web's Zod schema (strip mode) remain valid.
- **Curriculum parity:** Files in `assets/curriculum/journey-*.txt` must stay byte-for-byte identical to `src/journey-*.txt`.
- **Time & analytics:** Use `ColomboTime` (`+05:30`) and `AlCalculations.sessionSecondsInWindow` for exact interval clipping (with proportional fallback for legacy sessions). Keep `[CatchUpTrace]` debug logs only via `debugPrint` in `CatchUpAnalytics`.
- **UI & navigation:** Preserve the 5-tab shell (`Today`, `Studies`, `Focus`, `Planner`, `Notebook`), lean 2-tab `Studies` (`Syllabus`, `Classes`), clean flat chart styling in `lib/theme/analytics_charts.dart`, and layered paper-depth widgets in `lib/theme/paper_widgets.dart`.
- **Notifications:** `ClassNotificationService` schedules weekly `Asia/Colombo` attendance check-in reminders (30 min before tuition or 6:00 AM before 6:30 AM school) opening `class_checkin_sheet.dart`. School absences never trigger recovery nagging.
- **Context budget:** Do not edit Web files (`src/`) from an Android task unless changing a shared contract or curriculum file.

See [docs/reference/mobile-app.md](../../docs/reference/mobile-app.md) for the full module map.
