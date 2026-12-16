# Rhythm Astra Handoff

## Release candidate update (2026-12-16)

This section supersedes the earlier finalization-branch status below for the candidate `rhythm/academic-intelligence-release`. It is based on the reviewed Day Replay and Next Actions commits merged onto the approved stable logic baseline. The candidate includes a narrow Planner duplicate React key correction. The full report, exact source ancestry, runtime commands, screenshot artifacts, and outstanding failures are recorded in [RHYTHM_INTELLIGENCE_REPORT.md](RHYTHM_INTELLIGENCE_REPORT.md).

Candidate checks completed before this follow-up: typecheck, lint, unit tests (89/89), build, deployment tests (8/8), and Firestore rules tests (7/7) passed. The diagnostic browser test ran once against fresh `demo-studyforge` emulators and passed: an immediate normal backup export and a fresh authoritative server read both contained the two expected deferred revision outcomes. This does not reproduce the earlier intermittent missing-review result. The one complete frozen-source E2E run executed all 40 enabled tests across 8 fresh emulator shards, with zero retries or skips; 38 passed and 2 failed. Failures: `workspace.spec.ts:928` paper retest backup assertion (expected `true`, got `false`) and `workspace.spec.ts:2448` high-volume study book Exam mark (expected `aria-pressed="true"`, got `false`). These remain unresolved; the browser-suite release gate is open. See [RHYTHM_INTELLIGENCE_REPORT.md](RHYTHM_INTELLIGENCE_REPORT.md) for exact evidence. No production services or rules were modified. Candidate integration remains pending architect review.

Branch: `rhythm/logic-finalization`
Starting revision: `cb898362aba5e7f35c0de7f0194e9873a0f08547`

This handoff describes the source at the finalization branch tip. It is based on targeted source inspection and static Git consistency checks only. No build, typecheck, lint, tests, emulator, browser, or screenshot verification was run.

## Status key

- **Implemented and connected by source inspection** means the inspected source has a visible path between the named entry points. It does not establish runtime correctness.
- **Partially implemented** means relevant source exists, but part of the requested path or guarantee is not present or not confirmed.
- **Missing** means no complete path was identified in inspected source.
- **Runtime verification deferred** applies to every feature until Astra's verification pass.

## Feature inventory and connected workflows

| Workflow | Source status | Evidence / limits |
|---|---|---|
| Studies → Backlog → Planner | Implemented and connected by source inspection | Backlog evidence and task entry points in `src/backlog.ts`, `src/backlog-view.tsx`, and `src/planner.tsx`; validate routing and writes at runtime. |
| Planner playlist/scheduled activity → Focus | Implemented and connected by source inspection | `src/planner-playlist.tsx`, `src/planner.tsx`, `src/focus-session.ts`, and `src/focus.tsx`. Agenda launches now carry topic arrays and recording/paper metadata. |
| Focus → measured session | Implemented and connected by source inspection | `src/focus.tsx`, `src/focus-session.ts`, `src/activity-completion.ts`; session save precedes optional completion handoff. Timer recovery remains unverified. |
| Measured session → optional academic outcomes → Studies | Partially implemented | `src/activity-completion-view.tsx` records session-linked revision and optional outcomes; stale baseline and sync handling exist. Verify every outcome and retry path. |
| Revision → history and schedule | Implemented and connected by source inspection; runtime verification deferred | `src/focus.tsx` creates account-scoped batch state for the generated measured-session ID before timer execution begins, captures per-topic baselines, presents explicit topic ordering, and lets the learner defer outcomes, skip, and pause/resume. `src/activity-completion-view.tsx` submits each deferred outcome only after measured-session persistence, with stable event IDs and per-topic retry state. `src/revision-batch.ts` keeps recovery state local to the account. Reload, synchronization, and date rollover still need runtime coverage. |
| Missed class → recording recovery → explicit catch-up | Implemented and connected by source inspection | `src/backlog.ts`, `src/backlog-view.tsx`, recording editor and playback helpers; catch-up is explicitly confirmed by topic. |
| Paper plan → attempt → marks → corrections → practice → retest | Implemented and connected by source inspection; runtime verification deferred | `src/paper-practice.tsx` creates a distinct `paperPractice` record for a repeat attempt. `src/focus.tsx` saves the measured attempt session first; `src/activity-completion-view.tsx` then provides required, retryable paper finalization against that saved session and blocks optional-outcome skip until the link exists. It can recover when the paper record has not synced yet without saving the measured session again. `src/paper-workflow.ts` derives mistakes only from the linked assessment, selects the latest retest deterministically, and recognizes “Attempt in progress” only from a compatible live timer context. Marking, correction review, backlog practice, and retest entry points are present; verify idempotency, atomicity, retries, and every recovery state at runtime. |
| Academic evidence → Today and statistics | Implemented and connected by source inspection | `src/academic-intelligence.ts`, `src/academic-statistics.ts`, `src/today.tsx`, `src/notebook-data.ts`; same evidence sources appear to feed both. Verify aggregation and date edges. |
| Schedule disruption → replan preview → explicit confirmation | Implemented and connected by source inspection; runtime verification deferred | `src/planning.ts` calculates a current-time Colombo preview and preserves committed slot durations when no valid alternative fits; `src/planner.tsx` shows the preview and requires explicit Apply. `src/planner-projections.ts` and `src/planning.ts` both use `allocateStudyIntervals` from `src/scheduling.ts`; request options distinguish indivisible committed slots, chunked projection work, and one-slot preview suggestions. Both pre-account for measured, active, and scheduled qualifying study, protect fixed/locked work, honor playlist order and break preferences, and avoid overlap with retained/fallback slots. Today/Planner expose capacity, unknown work, overload, and remaining-free-time results. Runtime regressions are still required for ordering, capacity, and Colombo boundaries. |
| Seven activity types | Implemented and connected by source inspection; runtime verification deferred | `src/domain.ts`, `src/planner.tsx`, `src/planner-playlist.tsx`, `src/today.tsx`, `src/focus-session.ts`, `src/focus.tsx`, and `src/activity-completion-view.tsx` provide launch/session paths for school, live class, recording, self-study, revision, question practice, and paper practice. Topic, task, recording, paper, and stage metadata are forwarded by the inspected entry points. End-to-end behavior remains unverified. |

## Architecture and authoritative records

- `session` is the measured interval and owns actual measured seconds. Multi-topic coverage should still count one session once.
- `topicReview` is authoritative per-topic revision evidence and can reference one shared measured session.
- `paperPractice` represents an attempt lifecycle; marks, mistakes, and retests are separate authoritative evidence.
- `lesson.attendanceMinutes` represents actual attended duration; scheduled blocks are not attendance evidence.
- `task` represents a plan or obligation. A saved session does not, by itself, complete the task.
- `recording` playback progress is separate from measured study time; confidence and learning state are separate from task completion.
- `src/rhythm-contracts.ts` owns `ActivityLaunchContext` and `ActivityCompletionHandoff`. The React completion view is `src/activity-completion-view.tsx`; `src/activity-completion.ts` owns local draft recovery and handoff persistence.
- `src/planning.ts` now owns the shared normalizer for legacy block-linked planned tasks. `src/planner-projections.ts` applies it before calculating projections, and `src/academic-intelligence.ts` uses the same helper for Today projections.
- Workspace records are account-scoped through the configured signed-in account. See `docs/RHYTHM_LOGIC_CONTRACTS.md` for the schema, transaction, and compatibility boundaries.

## Relevant implementation entry points

- Focus launch and measured save: `src/study-ui.tsx`, `src/focus-session.ts`, `src/focus.tsx`, `src/timer.ts`, `src/activity-completion.ts`.
- Completion/outcomes and local revision batch: `src/activity-completion-view.tsx`, `src/revision-batch.ts`.
- Planner and scheduling: `src/planner.tsx`, `src/planner-playlist.tsx`, `src/planner-projections.ts`, `src/planning.ts`, `src/scheduling.ts`, `src/scheduling-priorities.ts`, `src/academic-intelligence.ts`.
- Studies/revision: `src/ink-revision.tsx`, `src/syllabus.tsx`, `src/topic-detail.tsx`.
- Missed classes and recording recovery: `src/backlog.ts`, `src/backlog-view.tsx`, `src/recordings.ts`, `src/recording-editor.tsx`.
- Paper lifecycle: `src/paper-workflow.ts`, `src/paper-practice.tsx`, `src/paper-marking.tsx`, `src/paper-corrections.tsx`, `src/mark-feedback.tsx`.
- Academic summaries: `src/today.tsx`, `src/academic-statistics.ts`, `src/notebook-data.ts`.

## Known logic and release risks

Retain these open risks until specifically verified or accepted:

1. Concurrent assessment linking can race because Firestore Web transactions cannot query the records collection.
2. Concurrent recurring-commitment generation can collide between refresh and commit.
3. Firestore rule enforcement and linked-write access-budget behavior require emulator/security verification.
4. Backup import paths and legacy backup compatibility require import/export verification.
5. Timer behavior under reload, suspension, reconnect, and recovery is unverified.
6. Cross-midnight measured-time apportionment has known limitations.
7. Historical dangling references remain readable and are not silently repaired or deleted.
8. Production Firestore configuration may differ from the repository setup; no production configuration was changed.
9. Paper “Attempt in progress” is derived from a compatible live timer context. There is no persisted paper active-session pointer; after reload, verify timer restoration before relying on that display.
10. Planner preview and projection share the interval allocator but intentionally use different request options for committed slots and suggestions. Regression coverage must confirm those options preserve saved availability, daily budget, actual measured study, fixed/locked/active work, meals/rest, explicit playlist order, Colombo current-day elapsed time, and unscheduled work.
11. Local revision-batch recovery depends on browser storage. Verify storage failures, account changes, reload during an active timer, retries, and Colombo-date rollover.
12. Manual source-level fixes in this branch have not been compiler-checked.

No new collections, schemas, migrations, auth behavior, Firestore rules, or production configuration were added. The only shared contract extensions are optional projection input/output fields in `src/rhythm-contracts.ts`.

## Astra verification plan

Runtime verification was deferred by instruction. Source logic listed above is not a runtime correctness claim. Required coverage:

- Unit tests for paper evidence derivation (undefined/missing assessment, newest failed retest after old success, stable tie ordering), task completion, and independent attempts.
- Unit tests for shared projection normalization, task/block de-duplication, fixed commitments, locked/active tasks, saved focus budgets, measured study offsets, breaks, playlist order, unknown duration, overload warnings, Colombo date/minute rollover, and preview confirmation.
- Integration tests for each of the seven activity types through launch, measured save, optional outcomes, retry/recovery, and return to authoritative Studies state.
- Integration/emulator tests for account isolation, session idempotency, linked review writes, paper marking atomicity, catch-up confirmation, recording progress, recurrence collision, Firestore rules/access budget, and backup import.
- Browser regression for Planner playlist, Today recommendations, topic actions, recording continuation, revision queue, paper practice, completion recovery, and responsive navigation.
- Verify actual attendance separately from schedule, measured seconds separately from estimates, playback separately from study, confidence separately from completion, one count per multi-topic session, Combined Mathematics aggregation, authoritative paper marks, retest history, and consistent Today/Notebook evidence.

## Visual, accessibility, and device requirements

- Preserve the existing Trululu visual identity and workspace behavior; do not redesign the application. Existing references include `docs/TRULULU_CRAFTSMANSHIP.md`, `docs/TRULULU_UX_PROGRESS.md`, `docs/TRULULU_PROGRESS.md`, and `docs/craftsmanship/`.
- Preserve the existing Hesara workspace behavior and account separation.
- Verify keyboard navigation, visible focus, dialog labeling and dismissal, screen-reader status/error announcements, form labels, and non-color-only status.
- Verify mobile layouts, touch targets, overflow, and task/detail readability at narrow widths; verify desktop Planner density and keyboard operation.
- No screenshots or visual pass were performed for this package.

## Production blockers

- Complete the deferred compile, lint, unit, integration, emulator, browser, security, backup, and device checks above.
- Resolve or explicitly accept the listed concurrency, timer, cross-midnight, and historical-reference risks.
- Confirm production Firebase configuration and access rules against the release environment.
- Obtain architect approval of this finalization branch before integration. This branch has not been merged or deployed.
