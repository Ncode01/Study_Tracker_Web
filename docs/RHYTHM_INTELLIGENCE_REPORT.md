# Academic Intelligence Release Candidate Report

## Scope and ancestry

This candidate includes the approved Day Replay and academic recovery/action recommendation work. It keeps the four existing destinations (Today, Studies, Planner, Notebook); Day Replay is served inside Notebook at `/progress?date=YYYY-MM-DD`. It excludes the Study Day Simulator and all unselected Labs experiments. The work is limited to the Nadula A/L pilot; no new collections, persisted schemas, cloud services, paid APIs, auth changes, rules changes, or production configuration changes were made.

Starting baseline: `cdce68d173294423dd64751487787fa475ec8acb` (`origin/rhythm/logic-integration`). The approved R commit `98af9f67c71fb4e253a62b3bb2ecab02442dd05c` was merged first as `17b6dff3e940184c36b1be8b21cd4c59c9cd4e7e`; approved I commit `223d70c8b22b0e2e0bb37a564d7edb04b9bd74aa` followed as `febd90a09f63c7cc460831f03f3b72f9de5c6b56`. The release candidate adds a narrow Planner key fix on top of those merge commits. It has not been merged into integration.

## Implemented interfaces

- Day Replay derives date-scoped sessions, measured time allocation, subject/activity totals, attendance, review and assessment evidence, plan context, comparisons, and private copyable debrief from authoritative records. Colombo date boundaries and proportional cross-midnight allocation are handled by the replay derivation. Existing calendar squares link into date replay and users can return to the monthly overview.
- Today connects missed-class evidence to recording recovery and explicit catch-up, bounded due revision rescue, examination attention, and concrete next actions. Existing tasks and session/completion flows remain the record interfaces.
- Playback progress and lesson catch-up remain explicit learner actions. Recording playback is displayed separately from measured study. Unresolved/unknown evidence is labeled as such.
- Flexible Planner projection rows now use a key that distinguishes repeated intervals for the same task, eliminating the observed duplicate React key warning.

## Verification performed

All commands used the dedicated candidate worktree `/workspace/Study_Tracker_Web-academic-intelligence-release`.

- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm test` — passed, 14 files and 89 tests.
- `npm run build` — passed; Vite emitted the existing advisory that the main JS chunk exceeds 500 kB.
- `npm run test:deployment` — passed, 8 tests. This is test-only; no deploy was run.
- `FIREBASE_EMULATORS_PATH=/tmp/studyforge-emulators XDG_CONFIG_HOME=/tmp/studyforge-config FIREBASE_CLI_DISABLE_UPDATE_CHECK=1 npm run test:rules` — passed, 7 tests. Firestore emulator JAR was `cloud-firestore-emulator-v1.22.0.jar`; project `demo-studyforge`.
- `FIREBASE_EMULATORS_PATH=/tmp/studyforge-emulators XDG_CONFIG_HOME=/tmp/studyforge-config FIREBASE_CLI_DISABLE_UPDATE_CHECK=1 STUDYFORGE_CHROMIUM=/usr/bin/chromium npm run test:e2e` — latest full run completed against Auth and Firestore emulators for `demo-studyforge`; Chromium `/usr/bin/chromium`; 38 of 40 passed. Relevant passes include mobile Day Replay comparison/debrief copy, the new connected recovery-to-replay flow, dynamic recurrence attendance, confirmed exam scope navigation, account isolation, missed recording continuation, bounded revision rescue, transaction retry safety, and the duplicate-key regression. Fixture records/accounts were synthetic.
- Earlier targeted test: `INK_TEST_PATTERN='plan preview cancels, applies once, protects fixed time and survives reload'` with the same emulator/browser environment — passed; console assertion observed no duplicate `flex-…` key warning.

The full suite still has two failures. `paper attempt requires finalization, then marks, corrections, and retest persist` fails the final retest-in-backup assertion in the full run, but passes when run alone against a fresh emulator. `large study book, ink marks, drafts and navigation` fails its unchanged `Synced` assertion under full-suite load; it transitions through Offline to Needs attention. The Firestore v1.22.0 log records repeated `Failed to send a new message due to too many pending messagings in the back channel (10001)` and `NETWORK_ERROR`. This test passes alone with the same strict sync assertion. The remaining evidence points to emulator transport/backpressure during the long suite, but does not prove the cause. No retries or softened sync checks were added. The connected workflow is covered in one passing browser test, though the full suite is not green.

The following passed in isolation with fresh emulators: recurring attendance, confirmed-exam scope navigation, the connected recovery-to-replay workflow, paper attempt/retest persistence, and the large study-book sync check. The first three also passed in the full run after their test corrections.

Screenshots captured from the synthetic browser suite:

- [Today mobile](rhythm-intelligence-evidence/today-mobile-synthetic.png)
- [Notebook desktop](rhythm-intelligence-evidence/notebook-desktop-synthetic.png)
- [Planner desktop](rhythm-intelligence-evidence/planner-desktop-synthetic.png)
- [Connected recovery Today desktop](rhythm-intelligence-evidence/connected-recovery-today.png)
- [Connected Day Replay desktop](rhythm-intelligence-evidence/connected-day-replay-desktop.png)
- [Connected Day Replay mobile](rhythm-intelligence-evidence/connected-day-replay-mobile.png)

## Remaining gates and limits

- Resolve the two full-suite failures or establish and document a reliable emulator isolation strategy, then rerun the full e2e command to green.
- The connected synthetic workflow is now covered: lesson recovery reuses an existing recording task, records one measured recording session, saves playback and explicit catch-up, removes missed-lesson recovery, records an eligible revision, verifies its outcome in Day Replay, confirms the next action advances, exports one task/session/review, and reloads the replay. Evidence is in `tests/browser/intelligence-flow.spec.ts` and the linked screenshots.
- Review screenshots and accessibility/responsive details before visual refinement. This report is not a final design pass.
- Confirm production Firebase configuration and rules separately before any production release. No production endpoint was contacted.
- Final release commit SHA and candidate-only remote push SHA are reported in the parent-thread completion message to avoid a self-referential SHA in this file.
