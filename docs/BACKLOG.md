# StudyForge Engineering Backlog

Prioritized, code-verified findings across **Web (`src/`)**, **Android (`apps/android/`)**, **shared contracts (`shared/`)**, **Firebase (`firestore.rules`, `scripts/deploy.mjs`)**, and **tests/CI**. Generated from a full-repository source audit — every item cites exact files, symbols, and failure modes.

> Treat this file as a living work queue. Remove items once fixed and covered by tests (do not turn this into a historical release ledger).

---

## Summary

| Priority | Theme | Count |
| --- | --- | ---: |
| **P0** | Silent data loss, schema-invalid writes & correctness bugs | 5 |
| **P1** | Sync concurrency, Firestore 500-op limits, backup integrity, rules & error handling | 8 |
| **P2** | CI/CD, leftover debug logs, dead deps, parity gaps, bundle size & modularization | 7 |
| **P3** | Android test coverage, rules/parity fixtures & hygiene | 3 |

---

## P0 — Correctness Bugs & Silent Data Loss

### P0-1 · Silent cross-platform erasure of `lesson.caughtUpDates`
- **Where:** Android writes `caughtUpDates` (`Map<String, String>`) in `apps/android/lib/data/workspace_controller.dart` (`markTopicCaughtUp` L536–555, `saveFinishDraft` L2024–2031) and reads it in `apps/android/lib/models/curriculum_analytics.dart:797`. Web has **zero** references to `caughtUpDates`.
- **Impact:** `models.lesson` in `src/domain.ts:417-432` omits `caughtUpDates` and uses Zod strip mode. `SnapshotCache.apply` (`src/store.ts:163`) silently drops it, so any subsequent Web `put` / `commitChanges` / `commitMark` or backup export **permanently erases `caughtUpDates` from Firestore**. Separately, Android `updateLesson` (`workspace_controller.dart:972-980`) prunes `caughtUpTopicIds` when `topicIds` shrinks but forgets to prune `caughtUpDates`.
- **Fix:** Add optional `caughtUpDates` to `shared/schema/contract.json`, `src/domain.ts`, `firestore.rules`, `src/backup.ts` (v3 detection), Web `catchUp` (`src/store.ts:881-915`), and `src/notebook-catch-up.tsx`; prune `caughtUpDates` in Android `updateLesson`.
- **Verify:** Cross-platform fixture in `shared/schema/parity_fixtures.json` round-tripping `lesson.caughtUpDates` through Vitest, Flutter, and `tests/firestore.mjs`.

### P0-2 · Android `addBlock()` writes schema-invalid `block` records
- **Where:** `apps/android/lib/data/workspace_controller.dart:559-583`, called by `apps/android/lib/screens/class_checkin_sheet.dart:204`.
- **Impact:** Emits `startMinute` / `durationMinutes` instead of required `time` (`HH:MM`) and `minutes` (`int`), and attaches `subject` even when `category != 'study'`. Rejected by both `firestore.rules:76-82` (`commitment(d)`) and Web `itemSchema.safeParse()` (`src/domain.ts:295-302`). `StudyRecord.tryParse` misses it because it skips `block`.
- **Fix:** Emit `time` (`HH:MM`) and `minutes`, omit `subject` when `category != 'study'`, and validate `block` in `StudyRecord.tryParse`.
- **Verify:** Unit test in `apps/android/test/` + `tests/firestore.mjs` accepting Android-shaped `block` payloads.

### P0-3 · Android double-counts overlapping study sessions
- **Where:** `apps/android/lib/models/al_logic.dart:331-363` (`AlCalculations.secondsForDay`, `subjectSecondsForDay`) vs Web `src/study-time.ts` (`creditedSessions`).
- **Impact:** Android sums `sessionSecondsInWindow()` naively across sessions, double-counting overlapping manual or multi-device sessions. Independent per-subject flooring in `subjectSecondsForDay` can also drift from the daily total in `secondsForDay`.
- **Fix:** Port Web's sweep-line interval deduplication (`creditedSessions`, preferring exact `intervals[]` over proportional estimates) into `AlCalculations`.
- **Verify:** Add shared overlapping-session fixtures tested by both Vitest and Flutter.

### P0-4 · Android review mutations diverge from Web contract
- **Where:** `apps/android/lib/data/workspace_controller.dart:440-507`, `1224-1269`, `1966-2009` vs `src/store.ts:942-1090`.
- **Impact:**
  - `recordTopicReview` and `saveFinishDraft` do not update `topic.learning` / `topic.status` or emit `learningEvidence`.
  - `undoTopicEnrollment` (L1224–1234) deletes `revisionSeq` instead of incrementing it (allows stale replay).
  - `correctLastReviewOutcome` (L1237–1269) does not increment `sequence` / `revisionSeq`, uses current `preferences.intervals` instead of `latest.intervalsUsed`, and drops `approvedDue`.
- **Fix:** Align all four Android mutations with Web's `commitReview` contract, including `learningEvidence` generation and monotonic `revisionSeq`.
- **Verify:** Add unit tests covering enroll → review → correct → undo on Android matching Web invariants.

### P0-5 · Android `LocalRecordRepository._loadFromDisk` silently wipes corrupt data
- **Where:** `apps/android/lib/data/record_repository.dart:131-145`.
- **Impact:** If `BackupPayload.parse(raw)` throws (partial write, schema mismatch, unsupported version), an empty `catch (_)` swallows it, leaves `_records` empty, and `if (_records.isEmpty)` overwrites the user's JSON file on disk with blank default subjects.
- **Fix:** Preserve/rename the unreadable file (`.corrupt.<timestamp>`), surface the recovery error to `WorkspaceController` UI, and never overwrite silently.
- **Verify:** Unit test feeding corrupt JSON into `LocalRecordRepository` and asserting original bytes are preserved.

---

## P1 — Sync, Reliability, Backup & Concurrency

### P1-1 · Android lacks `relationshipVersions` guards & `putBatch` 500-op chunking
- **Where:** `apps/android/lib/data/record_repository.dart:76-89` (`putBatch`), `workspace_controller.dart:406-430` (`setBulkTopicLearning`), `2061-2071` (`importBackupJson`).
- **Impact:** Android bypasses Web's `relationshipVersions` (`agenda-0`, `topics-*`, `tree-*`, `assessment-*`) markers on concurrent writes. `FirestoreRecordRepository.putBatch` submits all writes + deletes in one batch, failing Firestore's 500-op limit (`setBulkTopicLearning` breaks at >250 topics; `importBackupJson` at >500 records).
- **Fix:** Chunk `putBatch` at ≤400 ops (or leave headroom for marker stamps) and touch matching `relationshipVersions` buckets on Android topic/lesson/assessment/planner mutations.

### P1-2 · Web `commitChanges` & `batch` miscount Firestore's 500-write ceiling
- **Where:** `src/store.ts:821` (`commitChanges`), `src/store.ts:778` (`batch`).
- **Impact:** `commitChanges` caps data ops at `450` without counting overhead stamps (`agenda-0`: 1, `assessment-*`: ≤32, `tree-*`: ≤32, `topics-*`: ≤32 → up to `547 > 500`). `batch()` caps at `400` + up to `97` markers = `497`.
- **Fix:** Include actual marker write counts in the pre-commit guard before calling `runTransaction`.

### P1-3 · Backup import/export parity & ordering bugs (Web + Android)
- **Where:** Web `src/backup.ts:60-112, 326-340`; Android `workspace_controller.dart:2056-2071`, `record_repository.dart:96-102`, `settings_screen.dart:49-111`.
- **Impact:**
  - Web `order` array omits `lesson`, `exam`, `topicReview`, `plannerDay`, `milestone`, `preferences`, `learningEvidence`, `learningBaseline`, `academicTarget` — `indexOf` returns `-1`, sorting them before `commitment`/`occurrence`.
  - Web `backupDependencies()` omits `learningEvidence.sessionId` and `academicTarget.previous`.
  - Android `FirestoreRecordRepository.replaceAll()` never deletes remote records absent from the backup ("Restore" silently acts like overwrite-merge).
  - Android `importBackupJson` skips same-ID conflict checks, relationship validation, and the 30 MB limit; `_importBackup` parses the JSON payload twice.
  - Known remaining limit: linked revision history >400 records cannot commit as one atomic group.
- **Fix:** Complete Web `order` and `backupDependencies()`; fix Android `replaceAll` delete diffing, conflict/validation checks, and single-pass parsing.

### P1-4 · Android `saveCatchUpTarget` & `recordLearningBaseline` edge cases
- **Where:** `apps/android/lib/data/workspace_controller.dart:1483-1501`, `1620-1675`; `record_repository.dart` (local mode).
- **Impact:** `recordLearningBaseline` doesn't check whether `learning-baseline` already exists (fails with `permission-denied` on repeat calls per `firestore.rules:200`) and doesn't sort `readyKeys`. `saveCatchUpTarget` omits `start <= deadline`, duplicate `scope[].key`, and `0 < periods <= 610` checks. Local mode allows overwriting/deleting immutable kinds (`learningEvidence`, `learningBaseline`, `academicTarget`).
- **Fix:** Guard immutability in both `WorkspaceController` and `LocalRecordRepository`; validate target bounds before saving.

### P1-5 · Incomplete `StudyRecord.tryParse` validation on Android
- **Where:** `apps/android/lib/models/record_models.dart:421-475`.
- **Impact:** Only validates 7 of 27 record kinds (skips `block`, `task`, `commitment`, `occurrence`, `assessment`, `academicTarget`, `learningEvidence`, `learningBaseline`, etc.) and omits several `firestore.rules` constraints (`caughtUpTopicIds ⊆ topicIds`, `session.seconds is int`, `topicReview` fields, `exam.scopeStatus`, `plannerDay` bounds).
- **Fix:** Expand `StudyRecord.tryParse` to validate all active kinds against `shared/schema/contract.json`.

### P1-6 · `coverageForTopic` semantics divergence (Web vs Android)
- **Where:** `src/al.ts:209` vs `apps/android/lib/models/al_logic.dart:218-226`.
- **Impact:** Web returns `status: "covered"` whenever any lesson exists — **even if the only lesson is `attendance === "missed"`**. Android returns `"covered"` only when attended, and `"missed"` when missed and not caught up.
- **Fix:** Agree on one canonical status contract (recommend Android's distinction between `covered` and `missed`) and cover with shared tests.

### P1-7 · `firestore.rules` placeholder `replace()` footgun & missing field checks
- **Where:** `firestore.rules:5,10,11`, `scripts/deploy.mjs:46-47`.
- **Impact:** `isOwner(uid)` repeats `STUDYFORGE_*_UID_REQUIRED` in both `owners` (L5) and `uid != '...'` guards (L10–11). Deployment works only because `deploy.mjs` uses `String.prototype.replace()` (first occurrence); refactoring to `replaceAll()` would lock out both owners. Also missing checks for `lesson.caughtUpDates` / recovery fields, `academicTarget.start <= deadline`, middle entries of `academicSeries.rules`, and `academicOccurrence.execution` entries.
- **Fix:** Remove redundant placeholder comparison lines in `firestore.rules` (keep placeholder only in `owners` list) and tighten field validation alongside P0-1. *(Ask user before modifying `firestore.rules` allowlists or deploying.)*

### P1-8 · Zero global error boundaries on Web and Android
- **Where:** `src/main.tsx` (0 `ErrorBoundary` instances); `apps/android/lib/main.dart` (0 `FlutterError.onError` / `PlatformDispatcher.instance.onError` / `ErrorWidget.builder`).
- **Impact:** Any uncaught render or async error can blank the Web app or crash Android silently without a recovery screen or safe retry.
- **Fix:** Add a lightweight React `ErrorBoundary` around routes (with reload/export hint) and configure Flutter error hooks + friendly fallback widget.

---

## P2 — CI/CD, Hygiene, Parity & Performance

### P2-1 · No CI/CD pipeline (`.github/` is empty)
- **Fix:** Add `.github/workflows/ci.yml` running:
  - `journey-*.txt` byte-for-byte hash parity check (`src/` vs `apps/android/assets/curriculum/`).
  - Web: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
  - Rules: `npm run test:rules` (Java 21).
  - Android: `flutter analyze`, `flutter test`.
  - Optional nightly/manual job: `npm run test:e2e`.

### P2-2 · Leftover `[CatchUpTrace]` debug logging in Android production paths
- **Where:** `apps/android/lib/data/workspace_controller.dart:547-550, 1006-1010`; `apps/android/lib/models/curriculum_analytics.dart:1143, 1204-1288` (plus static `_lastTraceSig`).
- **Fix:** Remove or gate behind `kDebugMode` once catch-up diagnostics are no longer needed, and eliminate static mutable `_lastTraceSig`.

### P2-3 · Unused direct dependencies
- **Web (`package.json`):** `date-fns` (`^4.4.0`) — zero imports across `src/`, `tests/`, configs.
- **Android (`apps/android/pubspec.yaml`):** `cupertino_icons` (`^1.0.8`) — zero imports across `lib/` and `test/`.
- **Fix:** Remove in a dedicated chore PR and verify clean build/tests.

### P2-4 · Cross-platform feature parity gaps
- **Missing on Android (present on Web):** `timer-ownership.ts` single-owner coordination; `pendingMarks` queued mark reconciliation.
- **Missing on Web (present on Android):** `caughtUpDates` per-date catch-up attribution (tracked in P0-1).

### P2-5 · Web initial bundle size & missing route-level code splitting
- **Where:** `src/main.tsx` and `dist/assets/`.
- **Evidence:** Initial JS chunk is **~888 KB** (plus `firestore` ~563 KB, `charts` ~431 KB, `index.css` ~86.5 KB). Only `NotebookIntelligence`, `CatchUp`, and dashboard plots use `React.lazy()`. Unused Cyrillic font subsets (~167 KB total for `caveat`/`lora`) also ship in `dist/assets/`.
- **Fix:** Lazy-load `Planner`, `AcademicJourney`, `Focus`, `Settings`, `Studies`, and `Assessments`; trim unneeded non-Latin font subsets if feasible via Vite/font config.

### P2-6 · Oversized monolithic source files (refactor opportunistically)
Files exceeding 1,200 lines that slow down reviews and AI-agent context efficiency:
- Web: `tests/browser/workspace.spec.ts` (3,390), `src/planner.tsx` (2,270), `src/pilot-map.tsx` (1,856), `src/notebook.css` (1,728), `src/journey-detail.tsx` (1,576), `src/notebook-intelligence.tsx` (1,510), `src/studies.css` (1,417), `src/domain.ts` (1,355), `src/notebook-catch-up.tsx` (1,239), `src/store.ts` (1,138).
- Android: `planner_screen.dart` (2,410), `studies_screen.dart` (2,334), `notebook_screen.dart` (2,298), `workspace_controller.dart` (~2,095), `curriculum_analytics.dart` (~1,960), `focus_timer_screen.dart` (1,624), `analytics_charts.dart` (1,227).
- **Guideline:** Split along clear domain boundaries only when touching a file — do not do risky big-bang rewrites.

### P2-7 · Minor Web edge cases
- `src/note-drafts.ts:52-59`: `Number(draft.minutes) || undefined` silently clears invalid strings (`"abc"`, `"0"`, `"-5"`); module-level `sessions` `Map` (`:121`) is not evicted on sign-out.
- `src/store.ts:893`: `catchUp` calls `itemSchema.parse(snapshot.data())` without checking `snapshot.exists()` (throws raw `ZodError` instead of `stale` if the occurrence was deleted).
- `src/store.ts:417, 480`: `getDocsFromServer` inside `runTransaction` is non-transactional — safe only while all clients respect `agenda-0` (blocked on P1-1).

---

## P3 — Testing & Polish

### P3-1 · Android test coverage gap
- Currently only 3 test files (~865 lines) vs Web's 30 Vitest files + rules + E2E.
- Highest-value additions:
  1. `WorkspaceController` mutation tests (`addBlock`, `updateLesson`, `recordTopicReview`, `correctLastReviewOutcome`, `undoTopicEnrollment`, `saveCatchUpTarget`, `recordLearningBaseline`, `saveFinishDraft`, backup import/export).
  2. `LocalRecordRepository` corrupt-file recovery & immutability tests.
  3. `FirestoreRecordRepository` chunking (`>500` ops) and `replaceAll` diff-delete tests (via fake).
  4. `AlCalculations` overlap-dedup & subject-flooring tests.

### P3-2 · Expanded shared parity & security rules tests
- Add shared fixtures in `shared/schema/parity_fixtures.json` for `lesson.caughtUpDates`, non-study `block`, and overlapping `session.intervals`.
- Split `tests/browser/workspace.spec.ts` (3,390 lines) by feature area so failures isolate quickly in CI.

### P3-3 · Minor cleanup & scalability watch
- Replace custom `mathMin` helper in `apps/android/lib/data/workspace_controller.dart:1671` with `dart:math`'s `min`.
- Monitor `firestore.indexes.json` (currently empty) as `topic` / `lesson` / `session` history grows across 2026–2028.

---

## Recommended Execution Order

1. **Sprint 1 — Data Integrity (P0-1 through P0-5):** Stop silent `caughtUpDates` stripping, fix `addBlock()` schema bug, protect `LocalRecordRepository` from corrupt wipes, port overlap dedup to Android, align review mutations.
2. **Sprint 2 — Sync, Rules & Safety (P1-1 through P1-8):** `putBatch` chunking + `relationshipVersions` on Android, `commitChanges` ceiling fix, backup `order`/`replaceAll` fixes, `StudyRecord.tryParse` completion, `firestore.rules` placeholder cleanup, error boundaries.
3. **Sprint 3 — Guardrails & Hygiene (P2-1 through P2-3, P3-1):** GitHub Actions CI enforcing parity + tests, remove `[CatchUpTrace]` & unused deps, add `WorkspaceController` & `LocalRecordRepository` tests.
4. **Ongoing — Performance & Modularity (P2-4 through P2-7, P3-2, P3-3):** Route code splitting, opportunistic file splits when modifying large screens, and Web/Android feature parity polish.
