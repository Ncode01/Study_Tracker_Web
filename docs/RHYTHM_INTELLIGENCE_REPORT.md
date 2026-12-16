# Academic Intelligence Release Candidate Report

## Stabilization follow-up

This separate branch starts from candidate `01a9749aa2be14e3986457f4360517482bd381f6`. It adds an owner-authenticated online backup read using a fresh server snapshot, labels cached exports separately, preserves recovery export for unreadable records, and adds a submission lock and persisted-history label for paper corrections. Browser coverage now compares immediate revision and retest exports against authoritative synthetic emulator records, checks the separate cached-export label and account isolation, and captures DOM, browser-console, screenshot, and server exam diagnostics if the Exam mark assertion fails.

Per the owner's direct instruction, no tests, lint, typecheck, build, or emulator/browser checks were run on this branch. The prior report entries below describe verification on the earlier candidate SHA only and do not verify these changes. The Exam mark failure remains undiagnosed: on the prior candidate, the full synthetic E2E suite failed at the Exam mark assertion (`aria-pressed` expected `true`, received `false`). The new diagnostic instrumentation has not been executed, and no Exam product fix was inferred or made. This follow-up has only static source and diff review.

The paper retest test now requires a dated entry in the recorded retest history, checks that correction review closes after save, and immediately compares exported record IDs and contents with the emulator's authoritative server records. The revision export test uses the same independent comparison. The configured-account browser test also checks that Hesara's server backup does not include Nadula's synthetic private topic.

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
- E2E runner uses deterministic fresh-emulator shards. It resolves Firebase Tools' installed JavaScript CLI entry point from `firebase-tools/package.json` and invokes it with Node, avoiding Windows `.cmd` execution without enabling a shell. The run script prints failed browser assertions.
- Focused diagnostic, `workspace.spec.ts:617` (`multi-topic measured revision survives reload and saves ordered independent outcomes`), fresh `demo-studyforge` Auth/Firestore emulator and `/usr/bin/chromium`: 1 discovered, 1 executed, passed, 0 skipped. Immediately after the normal Settings backup export, the test read records using a fresh rules-disabled emulator test context and `getDocsFromServer`. The server snapshot contained both session-linked outcomes (`batch-b: Struggled`, `batch-a: Confident`), and the normal exported backup contained both as asserted. This run does not reproduce a missing transaction write or stale export. The earlier focused miss remains intermittent and its cause is undetermined; no delay or retry was added.
- One complete `npm run test:e2e` run after the diagnostic test source was frozen: 40 discovered, 40 executed, 38 passed, 2 failed, 0 skipped, no retries, 8 fresh emulator shards. Shards 1–3, 5–7 passed. Shard 4 failed `workspace.spec.ts:928` (`paper attempt requires finalization, then marks, corrections, and retest persist`): expected `true`, received `false`. Shard 8 failed `workspace.spec.ts:2448` (`large study book, ink marks, drafts and navigation`): expected the Exam mark button's `aria-pressed` attribute to be `true`, but it remained `false`. These two failures were not rerun; their causes remain unverified.
- Earlier targeted test: `INK_TEST_PATTERN='plan preview cancels, applies once, protects fixed time and survives reload'` with the same emulator/browser environment — passed; console assertion observed no duplicate `flex-…` key warning.

The browser verification gate remains open. The focused authoritative server read and immediate export both contained the two expected outcomes, so the earlier missing review was not reproduced and no storage fix is justified yet. The latest complete run has two unrelated unresolved browser failures: paper retest backup assertion in shard 4 and Exam mark persistence in shard 8. No retries or weakened assertions were introduced.

Targeted runs with fresh emulators also passed for recurring attendance, confirmed-exam scope navigation, connected recovery-to-replay, paper attempt/retest persistence, high-volume study-book sync, and the cross-tab review test.

Screenshots captured from the synthetic browser suite:

- [Today mobile](rhythm-intelligence-evidence/today-mobile-synthetic.png)
- [Notebook desktop](rhythm-intelligence-evidence/notebook-desktop-synthetic.png)
- [Planner desktop](rhythm-intelligence-evidence/planner-desktop-synthetic.png)
- [Connected recovery Today desktop](rhythm-intelligence-evidence/connected-recovery-today.png)
- [Connected Day Replay desktop](rhythm-intelligence-evidence/connected-day-replay-desktop.png)
- [Connected Day Replay mobile](rhythm-intelligence-evidence/connected-day-replay-mobile.png)

## Remaining gates and limits

- Investigate the intermittent missing review and the two latest browser failures (paper retest backup and Exam mark persistence) with focused evidence before changing behavior. The latest complete e2e gate is not green.
- The connected synthetic workflow is now covered: lesson recovery reuses an existing recording task, records one measured recording session, saves playback and explicit catch-up, removes missed-lesson recovery, records an eligible revision, verifies its outcome in Day Replay, confirms the next action advances, exports one task/session/review, and reloads the replay. Evidence is in `tests/browser/intelligence-flow.spec.ts` and the linked screenshots.
- Review screenshots and accessibility/responsive details before visual refinement. This report is not a final design pass.
- Confirm production Firebase configuration and rules separately before any production release. No production endpoint was contacted.
- Final release commit SHA and candidate-only remote push SHA are reported in the parent-thread completion message to avoid a self-referential SHA in this file.
