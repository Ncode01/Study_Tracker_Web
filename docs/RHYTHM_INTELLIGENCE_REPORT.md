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
- E2E follow-up: the runner now resolves Firebase Tools' installed JavaScript CLI entry point from `firebase-tools/package.json` and invokes it with Node, avoiding the Windows `.cmd` execution failure without enabling a shell. The run script prints the browser assertion message when a selected test fails. A concurrent full-suite attempt during this follow-up was invalid: source line numbers changed while shards were being selected, so later shard listings failed coverage validation; do not treat its partial aggregate as a valid suite result.
- Focused shard 3 follow-up, fresh `demo-studyforge` Auth/Firestore emulator, Chromium `/usr/bin/chromium`: 5 discovered, 5 executed, 4 passed, 1 failed, 0 skipped, no retries. The review test at `workspace.spec.ts:567` now waits for the explicit `Outcome saved` UI before proceeding. The shard then failed `workspace.spec.ts:617` (`multi-topic measured revision survives reload and saves ordered independent outcomes`): backup export omitted the expected `batch-a: Confident` `topicReview`, although the UI had reported `2 of 2 outcomes saved.` The exact failed expectation compares the exported review map to `{ "batch-b": "Struggled", "batch-a": "Confident" }`; actual contained only `batch-b`. No further browser rerun was made. This remains an unresolved persistence/visibility timing blocker; do not weaken the behavioral assertion.
- Earlier targeted test: `INK_TEST_PATTERN='plan preview cancels, applies once, protects fixed time and survives reload'` with the same emulator/browser environment — passed; console assertion observed no duplicate `flex-…` key warning.

The browser verification gate remains open. The earlier complete shard run was 39/40, with a review state cross-tab failure. During follow-up, one shard exposed a distinct missing persisted review in the ordered multi-topic revision test after the completion UI indicated both outcomes saved. The root cause is not established. No full suite was accepted after the source changes, no further browser rerun was made, and no assertion was relaxed.

Targeted runs with fresh emulators also passed for recurring attendance, confirmed-exam scope navigation, connected recovery-to-replay, paper attempt/retest persistence, high-volume study-book sync, and the cross-tab review test.

Screenshots captured from the synthetic browser suite:

- [Today mobile](rhythm-intelligence-evidence/today-mobile-synthetic.png)
- [Notebook desktop](rhythm-intelligence-evidence/notebook-desktop-synthetic.png)
- [Planner desktop](rhythm-intelligence-evidence/planner-desktop-synthetic.png)
- [Connected recovery Today desktop](rhythm-intelligence-evidence/connected-recovery-today.png)
- [Connected Day Replay desktop](rhythm-intelligence-evidence/connected-day-replay-desktop.png)
- [Connected Day Replay mobile](rhythm-intelligence-evidence/connected-day-replay-mobile.png)

## Remaining gates and limits

- Investigate why an exported topic-review record can be missing after the completion UI reports both deferred outcomes saved, and resolve the review/cross-tab browser failures. Then run the complete e2e gate once with stable test locations. The fresh-emulator shard strategy is implemented but the gate is not green.
- The connected synthetic workflow is now covered: lesson recovery reuses an existing recording task, records one measured recording session, saves playback and explicit catch-up, removes missed-lesson recovery, records an eligible revision, verifies its outcome in Day Replay, confirms the next action advances, exports one task/session/review, and reloads the replay. Evidence is in `tests/browser/intelligence-flow.spec.ts` and the linked screenshots.
- Review screenshots and accessibility/responsive details before visual refinement. This report is not a final design pass.
- Confirm production Firebase configuration and rules separately before any production release. No production endpoint was contacted.
- Final release commit SHA and candidate-only remote push SHA are reported in the parent-thread completion message to avoid a self-referential SHA in this file.
