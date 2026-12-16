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
- `FIREBASE_EMULATORS_PATH=/tmp/studyforge-emulators XDG_CONFIG_HOME=/tmp/studyforge-config FIREBASE_CLI_DISABLE_UPDATE_CHECK=1 STUDYFORGE_CHROMIUM=/usr/bin/chromium npm run test:e2e` — completed against Auth and Firestore emulators for `demo-studyforge`; Chromium `/usr/bin/chromium`; 36 of 39 passed. Relevant passed cases include mobile Day Replay comparison/debrief copy, account isolation, missed recording continuation/explicit catch-up, bounded revision rescue and exam scope, Today recording recovery, completed playback routing, measured revision and transaction retry safety, and the duplicate-key regression. Fixture records/accounts were synthetic.
- Earlier targeted test: `INK_TEST_PATTERN='plan preview cancels, applies once, protects fixed time and survives reload'` with the same emulator/browser environment — passed; console assertion observed no duplicate `flex-…` key warning.

The full browser command has three failures which remain release blockers pending triage: `Planner previews and adds bounded recurring class occurrences` timed out waiting for “Record attendance”; `creates syllabus, logs attendance and scope, and studies a topic` expected an outdated `Exam scope needs study · Confirmed` recommendation; `large study book, ink marks, drafts and navigation` ended at “Needs attention” during sync. These failures were not hidden or relaxed. Other browser coverage passed, but the complete end-to-end connected lifecycle was not verified as one single test.

Screenshots captured from the synthetic browser suite:

- [Today mobile](rhythm-intelligence-evidence/today-mobile-synthetic.png)
- [Notebook desktop](rhythm-intelligence-evidence/notebook-desktop-synthetic.png)
- [Planner desktop](rhythm-intelligence-evidence/planner-desktop-synthetic.png)

## Remaining gates and limits

- Triage and resolve or explicitly accept the three browser-suite failures, then rerun the full e2e command to green.
- Run a single connected synthetic workflow through lesson recovery, measured recording save, playback update, explicit catch-up, disappearance of recovery, eligible revision, dated Day Replay outcome, and changed next action; the suite currently verifies several component paths but not this entire chain in one browser test.
- Review screenshots and accessibility/responsive details before visual refinement. This report is not a final design pass.
- Confirm production Firebase configuration and rules separately before any production release. No production endpoint was contacted.
- Final release commit SHA and candidate-only remote push SHA are reported in the parent-thread completion message to avoid a self-referential SHA in this file.
