# StudyForge Engineering Backlog

Remaining code-verified items across **Web (`src/`)**, **Android (`apps/android/`)**, **Firebase (`firestore.rules`, `scripts/deploy.mjs`)**, and **tests/CI**. All 5 P0 data-integrity bugs (`caughtUpDates` stripping, Android `addBlock()` schema mismatch, overlap double-counting, review mutation divergence, and `LocalRecordRepository` corrupt-file wiping) plus `putBatch` chunking, `replaceAll` diff-delete, `commitChanges` marker overhead, Backup `order`/deps, `StudyRecord.tryParse` validation, `recordLearningBaseline`/`saveCatchUpTarget` guards, and global error boundaries have been fixed and verified.

> Treat this file as a living work queue. Remove items once fixed and covered by tests (do not turn this into a historical release ledger).

---

## Summary

| Priority | Theme | Count |
| --- | --- | ---: |
| **P1** | Android `relationshipVersions`, backup conflict UI, `coverageForTopic`, `firestore.rules` | 4 |
| **P2** | CI/CD, unused deps, Web/Android parity polish, bundle size & modularization | 6 |
| **P3** | Broader Android widget/service tests, E2E split & scalability watch | 3 |

---

## P1 — Sync, Rules & Semantics

### P1-1 · Android lacks `relationshipVersions` optimistic-concurrency guards
- **Where:** `apps/android/lib/data/record_repository.dart`, `apps/android/lib/data/workspace_controller.dart`.
- **Impact:** `putBatch` chunking (`<=400` ops) and `replaceAll` diff-deletes are now fixed, but Android still writes directly without touching Web's `relationshipVersions` (`agenda-0`, `topics-*`, `tree-*`, `assessment-*`) marker documents. Concurrent Web/Android edits on related records can bypass Web's transactional guards.
- **Fix:** Stamp matching `relationshipVersions` buckets inside Firestore transactions on Android topic, lesson, assessment, and planner mutations.

### P1-2 · Android backup import conflict checks & single-pass parsing
- **Where:** `apps/android/lib/data/workspace_controller.dart` (`importBackupJson`), `apps/android/lib/screens/settings_screen.dart`.
- **Impact:** The 30 MB byte limit and `replaceAll` diff-deleting are fixed, but Android still skips same-ID differing-record conflict checks, relationship/hierarchy validation, and parses the JSON string twice (preview + import).
- **Fix:** Reuse the parsed `BackupPayload` across preview/import and add conflict & relationship preflight matching Web's `src/backup.ts`.

### P1-3 · `coverageForTopic` semantics divergence (Web vs Android)
- **Where:** `src/al.ts:209` vs `apps/android/lib/models/al_logic.dart:218-226`.
- **Impact:** Web returns `status: "covered"` whenever any lesson exists — **even if the only lesson is `attendance === "missed"`**. Android returns `"covered"` only when attended, and `"missed"` when missed and not caught up.
- **Fix:** Agree on one canonical status contract (recommend Android's distinction between `covered` and `missed`) and add shared tests.

### P1-4 · `firestore.rules` placeholder `replace()` footgun & tighter field checks
- **Where:** `firestore.rules:5,10,11`, `scripts/deploy.mjs:46-47`.
- **Impact:** `isOwner(uid)` repeats `STUDYFORGE_*_UID_REQUIRED` in both `owners` (L5) and `uid != '...'` guards (L10–11). Deployment works only because `deploy.mjs` uses `String.prototype.replace()` (first occurrence); refactoring to `replaceAll()` would lock out both owners. Also missing validation for `lesson.caughtUpDates` / recovery fields, `academicTarget.start <= deadline`, middle entries of `academicSeries.rules`, and `academicOccurrence.execution` entries.
- **Fix:** Remove redundant placeholder comparisons in `firestore.rules` and tighten field validation. *(Requires explicit user approval before modifying `firestore.rules` allowlists or deploying.)*

---

## P2 — CI/CD, Hygiene, Parity & Performance

### P2-1 · No CI/CD pipeline (`.github/` is empty)
- **Fix:** Add `.github/workflows/ci.yml` running:
  - `journey-*.txt` byte-for-byte hash parity check (`src/` vs `apps/android/assets/curriculum/`).
  - Web: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
  - Rules: `npm run test:rules` (Java 21).
  - Android: `flutter analyze`, `flutter test`.
  - Optional manual/nightly job: `npm run test:e2e`.

### P2-2 · Unused direct dependencies
- **Web (`package.json`):** `date-fns` (`^4.4.0`) — zero imports across `src/`, `tests/`, configs.
- **Android (`apps/android/pubspec.yaml`):** `cupertino_icons` (`^1.0.8`) — zero imports across `lib/` and `test/`.
- **Fix:** Remove in a dedicated chore branch and verify clean builds/tests.

### P2-3 · Cross-platform feature parity polish
- **Missing on Android (present on Web):** `timer-ownership.ts` single-owner coordination; `pendingMarks` queued mark reconciliation.
- **Web UI for `caughtUpDates`:** Schema preservation and `catchUp()` updates are now live in `src/domain.ts` and `src/store.ts`; consider exposing per-date catch-up attribution directly in `src/notebook-catch-up.tsx` charts too.

### P2-4 · Web remaining bundle & static import splitting
- **Where:** `src/main.tsx` and `dist/assets/`.
- **Evidence:** Route-level lazy loading cut the initial `index` chunk from `~1.33 MB` (`393 kB` gzip) down to `~707 kB` (`214 kB` gzip). `src/planner.tsx`, `src/academic-journey.tsx`, and `src/focus.tsx` are still statically imported by secondary modules (`pilot-today.tsx`, `today.tsx`, `pilot-map.tsx`, `syllabus.tsx`, `main.tsx` `TimerDriver`). Unused Cyrillic font subsets (~167 KB) also ship in `dist/assets/`.
- **Fix:** Split `TimerDriver` out of `src/focus.tsx` and lazy-load remaining cross-imported subviews; trim unneeded non-Latin font subsets if feasible.

### P2-5 · Oversized monolithic source files (refactor opportunistically)
Files exceeding 1,200 lines that slow down reviews and AI-agent context efficiency:
- Web: `tests/browser/workspace.spec.ts` (3,390), `src/planner.tsx` (2,270), `src/pilot-map.tsx` (1,856), `src/notebook.css` (1,728), `src/journey-detail.tsx` (1,576), `src/notebook-intelligence.tsx` (1,510), `src/studies.css` (1,417), `src/domain.ts` (1,378), `src/notebook-catch-up.tsx` (1,239).
- Android: `planner_screen.dart` (2,410), `studies_screen.dart` (2,334), `notebook_screen.dart` (2,298), `workspace_controller.dart` (~2,211), `curriculum_analytics.dart` (~1,961), `focus_timer_screen.dart` (1,624), `analytics_charts.dart` (1,227).
- **Guideline:** Split along clear domain boundaries only when touching a file — avoid risky big-bang rewrites.

### P2-6 · Minor Web edge cases
- `src/note-drafts.ts:52-59`: `Number(draft.minutes) || undefined` silently clears invalid strings (`"abc"`, `"0"`, `"-5"`); module-level `sessions` `Map` (`:121`) is not evicted on sign-out.
- `src/store.ts:417, 480`: `getDocsFromServer` inside `runTransaction` is non-transactional — safe only while all clients respect `agenda-0` (blocked on P1-1).

---

## P3 — Testing & Polish

### P3-1 · Broader Android test coverage
- Core integrity tests are now in `apps/android/test/integrity_fixes_test.dart` (`26/26` total Android tests passing).
- Next highest-value additions: `FirestoreRecordRepository` chunking (`>400` ops) and `replaceAll` diff-delete tests (via fake), `ClassNotificationService`, and feature-screen widget tests (`planner_screen`, `studies_screen`, `notebook_screen`).

### P3-2 · Expanded rules tests & Playwright spec split
- Add `tests/firestore.mjs` cases for `lesson.caughtUpDates`, `academicTarget` `start <= deadline`, and Android-generated `block` / `lesson` payloads.
- Split `tests/browser/workspace.spec.ts` (3,390 lines) by feature area so failures isolate quickly in CI.

### P3-3 · Scalability watch
- Monitor `firestore.indexes.json` (currently empty) as `topic` / `lesson` / `session` history grows across 2026–2028.
- Known permanent limit: linked revision history >400 records cannot commit as one atomic backup group on Firestore Spark.

---

## Recommended Next Steps

1. **CI & Rules Safety:** Add GitHub Actions CI (P2-1) and, with approval, tighten `firestore.rules` placeholders & field validation (P1-4).
2. **Full Cross-Device Concurrency:** Port `relationshipVersions` stamps to Android (P1-1) and align `coverageForTopic` semantics (P1-3).
3. **Polish & Performance:** Remove unused deps (P2-2), add route-level code splitting (P2-4), and expand Android widget/fake-Firestore tests (P3-1).
