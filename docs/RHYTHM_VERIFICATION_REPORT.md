# Rhythm Logic Verification Report

## Scope and safeguards

Verification ran in `/workspace/Study_Tracker_Web-logic-verification` on `rhythm/logic-verification`, based on approved SHA `9ce83fb4516e4e75d5757b0f4100a0b863a03bf6`. The authorized source ref was `refs/heads/rhythm/logic-integration`; its remote head matched the approved SHA, and the verification branch was absent before setup. No live Firebase data, production credentials/configuration, deployment, merge, or Astra launch was used.

Firebase and browser runs used only project `demo-studyforge`, Auth `127.0.0.1:9099`, Firestore `127.0.0.1:8180`, and `firestore.rules`. The browser harness uses synthetic Nadula/Hesara accounts and fake Firebase settings. Before emulator runs, environment inspection found no `VITE_FIREBASE_*`, `FIREBASE_*`, or Google application credential variables. Firebase CLI confirmed the project is a demo project and blocks access to non-emulated services. Toolchain: Node 24.22.3, npm 11.19.1, Java 21.0.13, Chromium `/usr/bin/chromium`, firebase-tools 15.37.0, Playwright 1.65.1.

## Fixes made

- Restored planner ranking and estimate behavior and the missed-lesson catch-up match where selected topics were omitted from a generic backlog source; existing assertions stayed intact.
- Reduced Firestore rule evaluation work with kind-specific validation while preserving owner, authentication, shape, immutability, and linked-reference checks. Removed `session` and `task` from the generic reference fallback after review found it bypassed specialized link checks. Added a synthetic negative test for a task with a missing recording reference; all expected-success and expected-denial rule cases pass.
- Fixed revision batching to capture each topic’s live `revisionSeq` instead of a not-yet-populated launch baseline. Added browser coverage for ordered multi-topic revision, pause/reload, and independent outcomes.
- Made browser fixture writes additive within a test and moved owner-record cleanup to the test boundary. Added explicit synthetic-only clearing for backup round-trip tests so staged fixtures retain their intended records.
- Added focused browser coverage for Stopwatch/Target/Exam recovery, paper finalization through retest, Today recommendations/workload, Notebook study squares, complete backup round-trip, and multi-topic revision.
- Firestore emulator logs showed `10001` pending back-channel messages and `NETWORK_ERROR` during the original 450-topic browser fixture. The browser suite now runs this high-volume visual/state workflow last and uses a still broad synthetic book with all three subjects, all 12 topics in the active chapter, and reduced density in unrelated chapters. Its required sync assertion remains in place and passes.
- Added `npm run dev:emulator`, a safe local launcher that validates emulator host/ports/rules, starts only demo Auth/Firestore, creates synthetic identities, applies rendered local owner rules, and starts Vite with emulator mode enabled.

## Commands and results

| Command | Result |
|---|---|
| `npm ci` | Failed, exit 1: the default npm cache under `/home/agent` was unavailable. |
| `npm ci --cache /tmp/studyforge-npm-cache --prefer-online --loglevel=error` | Passed, exit 0; 973 packages installed. |
| `npm test` | Passed, exit 0; 72/72 tests. |
| `npm run typecheck` | Passed, exit 0. |
| `npm run lint` | Passed, exit 0. |
| `npm run build` | Passed, exit 0. Existing Vite warning: three JS chunks exceed 500 kB (largest 1,015.93 kB). |
| `npm run test:deployment` | Passed, exit 0; 8/8. This is a test only; no deployment script was run. |
| `HOME=/tmp/studyforge-home FIREBASE_CLI_DISABLE_UPDATE_CHECK=1 npm run test:rules` | Passed, exit 0; 7/7. Permission-denied log lines are expected negative authorization cases. |
| `HOME=/tmp/studyforge-home FIREBASE_CLI_DISABLE_UPDATE_CHECK=1 STUDYFORGE_CHROMIUM=/usr/bin/chromium npm run test:e2e` | Passed, exit 0; 35/35 in 4.8 minutes. One worker, demo Auth/Firestore emulators, synthetic records only. |
| `npm run dev:emulator` | Smoke-checked: app returned HTTP 200 at `127.0.0.1:5180`; Ctrl-C shuts down the local app and emulators. |

Earlier full E2E attempts exposed a test fixture cleanup bug, then emulator back-channel saturation in the large book flow. Both causes were diagnosed and addressed as described above. The final complete suite passed with all sync/retry assertions retained.

## Workflow evidence

Results are from browser interactions against the running emulator-backed app, not source inspection alone. “Pass” means the named path was exercised; it does not assert untested concurrency or date-boundary variants.

| # | Workflow | Runtime result |
|---|---|---|
| 1 | Studies, topic learning, classroom readiness | **Pass, sampled.** Syllabus creation, topic study, lesson attendance/scope, Academic Ink corrections, and class bulk operations passed. |
| 2 | Planner Day/Week/Backlog/playlist | **Pass, sampled.** Backlog selection/catch-up, multi-topic activity, playlist entry, preview/apply, cancel, and reload passed. Every calendar combination is not claimed. |
| 3 | Fixed commitments, flexible projections, replan | **Pass, sampled.** Preview and replan protected fixed time, applied once, and survived reload; stale preview was rejected. |
| 4 | Recurring school/tuition | **Pass, sampled.** Bounded recurring class preview/generation and school/tuition attendance transitions passed. Concurrent generation/collision is not covered. |
| 5 | Stopwatch/Target/Exam | **Pass, sampled.** All three modes saved and reloaded measured time; focus-break settings persisted. |
| 6 | Pause/resume/breaks/reload/recovery | **Pass, sampled.** Pause/reload and break settings, offline frozen finish, retry/reconnect, and timer save were exercised. Device suspension and storage failure remain untested. |
| 7 | Multi-topic study/completion | **Pass.** One measured session covered ordered multiple topics and independent topic outcomes; saved results survived reload. |
| 8 | Recording progress/explicit catch-up | **Pass.** Recording continuation retained progress; explicit topic catch-up was confirmed and persisted. |
| 9 | Continuous revision/independent outcomes | **Pass, sampled.** Ordered revision, pause/reload, and independent Struggled/Confident outcomes persisted. Date rollover and browser-storage failure are not covered. |
| 10 | Paper attempt/mark/corrections/practice/retest | **Pass.** Required attempt finalization linked to the saved session; marks, mistake correction, practice retest, and independent retest outcome persisted in export. |
| 11 | Today recommendations/workload | **Pass, sampled.** Due-review recommendation and the 65-minute workload projection matched synthetic records. |
| 12 | Notebook/study squares | **Pass.** A measured 30-minute session appeared in Notebook study squares; desktop/mobile study-book states were captured. |
| 13 | Backup import/export | **Pass.** Full synthetic export, clear, import to a fresh browser context, and re-export preserved the complete fixture record IDs and session data. |
| 14 | Isolation across synthetic workspaces / Hesara behavior | **Pass, sampled.** Synthetic Nadula and Hesara workspaces remained isolated in browser and rules tests. No real Hesara data was read. |
| 15 | Offline/sync/retry | **Pass, sampled.** Offline timer finish was preserved and saved after reconnect; failed mark writes could be retried; large-book sync and reload assertions passed. |

## Screenshots

All screenshots use synthetic demo data:

- [Studies desktop](rhythm-verification/evidence/studies-desktop.png)
- [Studies mobile](rhythm-verification/evidence/studies-mobile.png)
- [Planner multi-topic](rhythm-verification/evidence/planner-multi-topic.png)
- [Large study book desktop](rhythm-verification/evidence/studies-large-desktop.png)
- [Large study book mobile](rhythm-verification/evidence/studies-large-mobile.png)
- [Study selection](rhythm-verification/evidence/studies-selection.png)
- [Today workload](rhythm-verification/evidence/today-workload.png)
- [Notebook study squares](rhythm-verification/evidence/notebook-study-squares.png)

## Remaining risks and decisions

- **Architect acceptance:** concurrent assessment linking can race because Firestore Web transactions cannot query the records collection; concurrent recurring-commitment generation can collide; cross-midnight measured-time apportionment has known limits; and historical dangling references remain readable. See `docs/RHYTHM_ASTRA_HANDOFF.md` for the complete inventory.
- **Coverage limits:** timer device suspension, browser-storage failure, active-session recovery after account changes, Colombo date rollover, recurrence collision/concurrency, and simultaneous assessment linking were not directly verified. Planner projection variants were sampled, not exhaustively enumerated.
- **Runtime warning:** React logged duplicate key `flex-…` during a planner preview test. The test passed, but the warning should be traced because duplicate render keys have unsupported behavior.
- **Production blocker:** production Firebase configuration and rules were not inspected or changed. This local verification does not authorize production deployment or integration.

## Local emulator-backed launch

Use Node 24 and Java 21. From the verification worktree:

```sh
cd /workspace/Study_Tracker_Web-logic-verification
npm run dev:emulator
```

Open `http://127.0.0.1:5180`. The launcher starts only the configured demo Auth/Firestore emulators (`127.0.0.1:9099` and `127.0.0.1:8180`) and Vite. It creates the synthetic `nadula@studyforge.example` and `hesara@studyforge.example` accounts with local-only password `emulator-fixture`. Press Ctrl-C to stop the app and emulators. The script rejects a changed host, port, or rules path; it does not require a `.env` file or production Firebase values.
