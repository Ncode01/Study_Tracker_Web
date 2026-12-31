# System Architecture

StudyForge ships two clients against one owner-only **Firebase Spark** backend, unified by `shared/schema/contract.json` (v3) and mirrored NIE A/L 2017 curriculum files.

## High-Level Topology

```text
Web (React 19 + TS + Vite)        Android (Flutter / Dart)
  src/store.ts                      apps/android/lib/data/
  cloudRepository(uid)              FirestoreRecordRepository  |  LocalRecordRepository
        │                                    │                         │
        └────── single live listener ────────┘                atomic JSON file
                users/{uid}/records/{id}                      (offline-only mode)
                          │
              Firebase Spark (asia-south1)
         Email/Password Auth + Cloud Firestore
       users/{uid}/relationshipVersions/{bucket}  (Web tx guards)
```

## Web Application (`src/`)

- **Stack:** React 19, strict TypeScript 6, React Router DOM 7, Vite 8, Tailwind CSS v4, Zustand 5 (timer persistence), React Hook Form + Zod 4, Recharts 3, React Markdown 10, Firebase JS SDK 13, `@fontsource*` self-hosted fonts.
- **Entry & Routing:** `index.html` → `src/main.tsx` (`BrowserRouter` → `WorkspaceProvider` → `Shell`). Routes: `/` (`Today`), `/syllabus/:subject?` (`Syllabus`), `/syllabus/journey` (`AcademicJourney`), `/timer` (`Focus`), `/progress` (`NotebookIntelligence` lazy-loaded for pilot or `Analytics`/`Records`), `/planner` (`Planner`, pilot), `/settings` (`Settings`).
- **State & Persistence (`src/store.ts`, `src/workspace.tsx`):**
  - **No standalone IndexedDB demo DB.** Requires Firebase Auth (emulators used in `MODE === "test"`).
  - One live Firestore collection listener on `users/{uid}/records/{id}` using `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` (read-only while offline; writes require connectivity).
  - Server-confirmed empty collection seeds the 4 canonical A/L subject IDs. Invalid documents are isolated and recoverable via raw export.
  - Ephemeral client state: active timer & frozen finish draft (`localStorage` via Zustand, keyed by UID), best-effort tab lock (`src/timer-ownership.ts` using Web Locks API), note drafts (`sessionStorage` via `src/note-drafts.ts`).
- **Key Domain Modules:** `domain.ts` (27 Zod schemas), `al.ts` (indexes & spaced repetition), `calculations.ts` (`Asia/Colombo` helpers), `study-time.ts` (classification & exact interval clipping), `academic-workload.ts` (canonical obligations), `curriculum-weights.ts`, `journey-catalog.ts`, `notebook-analytics.ts`, `notebook-targets.ts`.

## Android Application (`apps/android/`)

See [mobile-app.md](mobile-app.md) for the complete Flutter directory layout, 5-tab navigation, notifications, and analytics modules.

## Optimistic Concurrency & `relationshipVersions` (Web)

Firestore web transactions read discovered documents by ID; an external query before a transaction can miss concurrent inserts. To protect cross-record invariants without Cloud Functions, `src/store.ts` reads/writes random UUID stamps in owner-only marker documents under `users/{uid}/relationshipVersions/{bucket}` (`agenda-0` and 32 buckets each for `tree-*`, `topics-*`, `assessment-*`). These markers stay outside the records listener and backups.

| Operation | Transaction Guard |
| --- | --- |
| Move, reparent, archive, or delete topic | Changed records + subject `tree-*` and affected `topics-*` markers; commits hierarchy & stamps together. |
| Add topic association or revision | Target topics + `tree-*` (for leaf check) + writes `topics-*` marker. Revisions also verify expected `revisionSeq`. |
| Delete / change assessment context | Assessment + `assessment-*` marker + linked mistakes (atomic detach preserving former assessment ID/title). |
| Link mistake to assessment | Assessment read + writes mistake and `assessment-*` marker. |
| Backup import group (≤400 records) | Reads incoming IDs + dependency records and guards new associations. |
| Planner `applyPlan` / Journey `saveJourneyPlan` | Checks captured snapshots + `agenda-0` guard before writing (up to 100 changes). |

## Backup v3 & Recovery (`src/backup.ts`, `record_models.dart`)

- **Current format:** JSON `version: 3` (round-trips losslessly between Web and Android). Web also accepts legacy `version: 1` and `version: 2`.
- **Limits:** 30 MB UTF-8 max, 20,000-record schema limit, insert-only import groups capped at 400 records.
- **Modes:** *Restore* requires an empty workspace, unchanged default subjects, or identical records; preserves overlapping historical sessions with warnings. *Merge* rejects conflicts and anomalies before writing.
- **Atomicity:** Each ≤400-record group commits atomically; whole-backup restore is resumable rather than globally atomic (re-previewing recognizes already-inserted records).

## Security Model (`firestore.rules`)

- Owner-only access (`isOwner(uid)`): requires `password` auth provider and UID matching the deploy-time allowlist injected by `scripts/deploy.mjs`. Checked-in rules contain placeholders and deny all access by default.
- Enforces schema bounds on core kinds (`lesson`, `exam`, `topicReview`, `preferences`, `task`, `block`, `plannerDay`, `milestone`, `commitment`, `occurrence`, `learningEvidence`, `academicTarget`, `learningBaseline`).
- `learningEvidence`, `learningBaseline`, and `academicTarget` are append-only / immutable (no delete/update).
- Optional backward-compatible fields such as Android's `lesson.caughtUpDates` remain permitted (no `hasOnly` on `lesson`).
- **Cross-device live timer sync (`users/{uid}/liveTimer/current`):** Single owner-only document outside `records/` (never pollutes Backup v3 or analytics). Writes occur **only on state transitions** (`Start`, `Pause`, `Resume`, `Mode`/`Target`/`Phase` change, `Finish`, `Take over`, `Discard`) using monotonic `version` transactions with `updatedAtServer` clock-offset compensation — **0 writes/sec while ticking**. Android stops its 1-second UI ticker when backgrounded (`WidgetsBindingObserver`), and Web gates writes to the timer-owning tab (`TimerTabOwnership`). Deletion is denied in rules so the monotonic `version` counter cannot regress.

## Known Architectural Limits

- **Cross-device concurrent session overlap:** Two devices validating against stale snapshots can both save overlapping Focus sessions (no distributed session lock). Both records are retained; reporting deduplicates covered instants once.
- **Whole-backup atomicity & >400 linked reviews:** Backup groups commit separately; a single linked revision history exceeding 400 records cannot be inserted in one atomic group and stays unresolved in the source file.
- **Older clients / direct writes:** Clients bypassing `relationshipVersions` markers can still introduce inconsistent references. Deploy Web UI and `firestore.rules` together.
- **Planner preview race:** A block inserted on another device between preview and apply may evade the snapshot check (best-effort personal planner, no distributed calendar lock).
- **Intermittent Studies sync contention:** Historically observed under heavy emulator load; manual catch-up shares the `agenda-0` guard with academic completion, though broader sync optimization remains open if needed.
- **Android optimistic concurrency:** `putBatch` chunks at ≤400 ops and `replaceAll` diff-deletes non-immutable remote docs, while `relationshipVersions` marker stamping on Android remains tracked in [BACKLOG.md](../BACKLOG.md).
- **Whole-workspace read scaling:** Single-listener startup reads scale with total record count per account.
- **Long-note drafts (`src/note-drafts.ts`):** Unlike short notes, older local long-note drafts without baselines should be treated conservatively across concurrent tabs.
- **Fault tolerance:** Web wraps routes in `AppErrorBoundary` (`src/main.tsx`); Android installs `FlutterError.onError`, `PlatformDispatcher.instance.onError`, and a fallback `ErrorWidget.builder` (`apps/android/lib/main.dart`). Local corrupt JSON files on Android are preserved (`.corrupt.<timestamp>`) and surfaced via `loadError` rather than overwritten.
- **Curriculum research gaps:** Incomplete prerequisite auditing and later-syllabus practical/objective mappings; see [curriculum-and-journey.md](curriculum-and-journey.md).
