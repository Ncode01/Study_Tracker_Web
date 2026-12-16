# Trululu Engineering Backlog

This is the development checkpoint after the stabilization campaign. Use it during feature work; it is not a release gate. Feature development may continue while findings remain open. Consult linked findings before changing their workflows, preserve the invariants below, and update this file when significant issues are fixed or discovered.

## Baselines and stabilization checkpoint

- **Original audit baseline:** `c424167860e4ab79a70eccb05ce873fd8c5f0138` (`Studies interaction refinements`), clean local `main`. The audit verified typecheck, lint, 43 unit tests, 5 rules tests, build, and browser tests (20/24 first run; 19/24 rerun). Four deterministic browser failures were outdated expectations; a populated Studies synchronization stall was intermittent and its cause unproven.
- **Latest stabilization checkpoint:** `2380267a0b8783cfb1a997b8ab4c2110d142975d` on `main`. Batch 01 was applied in this checkout as `6ace961` (the report's original patch commit was `11eb6a22e12e19b29dd4bc604261b4e6365ecc5c`; preserve this provenance distinction). Batch 02 completed in four commits through the checkpoint. At documentation start, the worktree was clean and `main` was five commits ahead of `origin/main`.
- **Reported completed stabilization:** corrected the four deterministic browser expectations while retaining record-level checks and failure diagnostics; protected tracked curriculum identity and excluded mismatched subject references in projections; made restore recover overlapping sessions and report anomalies while keeping merge conflict checks; made imports resumable and symmetric at the 30 MB limit; coordinated relationship-sensitive curriculum, revision, assessment, and import writes with owner-only version markers; atomically detached mistakes on assessment deletion while retaining historical assessment labels and retest links. These are bounded fixes, not proof that every related concern is resolved.
- **Reported verification at checkpoint:** typecheck, lint, build, 51 unit tests, 6 Firestore rules tests, and 30 Chromium tests passed. These results do not establish a cause or permanent fix for intermittent Studies sync, cover all backup/history sizes, or prove cross-device session exclusion.

## Open findings

Severity and evidence labels retain the audit's assessment. **Confirmed** means reproduced or established by source behavior; **suspected/unverified** means the report did not establish the runtime cause. “Trigger” says when to take the work on; it is not a prerequisite for unrelated feature development.

### P1 — Data integrity and core behavior

#### R02 · A backup can be exported successfully and rejected on restore

- **Severity / status:** P1; partially resolved. Restore now preserves overlapping sessions, reports historical anomalies, and supports resumable partial imports. A linked revision history exceeding 400 records remains unrecoverable as one insertion group; whole-backup restore is not atomic.
- **Problem / consequence:** exported history can include anomalies that cannot be inserted as a single group; group-by-group commits mean interruption can leave a partial workspace. Preserved overlapping sessions can double-count time. Merge deliberately rejects conflicts.
- **Evidence:** confirmed, reproduced in the audit (schema-valid overlapping sessions and the R01 subject move failed the former restore path). Batch 02 reports the current bounded recovery behavior.
- **Files / symbols:** `src/backup.ts` (preview, preflight, grouped import), `src/settings.tsx` (restore/merge UX), `src/store.ts` (insert-only import groups), `docs/ARCHITECTURE.md` (backup contract).
- **Recommended solution:** decide how to recover review histories over 400 linked records without exceeding transaction limits; clearly surface partial progress and retry; define historical overlap treatment and totals policy; preserve strict merge conflict handling. Avoid implying whole-backup atomicity.
- **Feature area / dependencies:** Settings backup/recovery, data portability, session history and totals. Coordinate with R07 transaction limits and R17 aggregation semantics.
- **Trigger:** backup format, recovery UX, historical review, session reporting, or import changes; prioritize before depending on larger linked histories.
- **Targeted verification:** version 1/2 round-trip; >400 linked reviews; interrupted group then retry; restore into seeded and empty workspaces; duplicate identical and conflicting IDs; overlapping sessions; assert resulting records and displayed totals.

### P2 — Reliability, integration, efficiency, and maintainability

#### R03 · Two tabs can overwrite or clear each other’s Focus recovery state

- **Severity / status:** P2; open.
- **Problem / consequence:** each tab owns a live timer but shares a UID persistence key. One tab can clear the other tab’s reload recovery while its timer still runs.
- **Evidence:** confirmed and reproduced with two timer stores and shared in-memory storage in the audit.
- **Files / symbols:** `src/timer.ts` (`TimerState`, persistence); `src/focus.tsx` (finish and clearing).
- **Recommended solution:** give drafts session-scoped identities and define explicit active timer ownership/takeover, including stale-owner expiry and recovery behavior.
- **Feature area / dependencies:** Focus multi-tab continuity; coordinate with R09/R21 acknowledgement and recovery rules.
- **Trigger:** multi-tab Focus, timer recovery, or local draft persistence work.
- **Targeted verification:** two tabs start independently, reload, finish, and clear in both orders; verify no live timer loses all recoverable state and owner switching is clear.

#### R04 · Insights counts commitments and double-counts linked study as planned work

- **Severity / status:** P2; open.
- **Problem / consequence:** Insights adds minutes from all tasks and blocks, including non-study commitments, linked task+block duplicates, and timed task estimates that differ from reserved intervals. Planned study totals disagree with Planner.
- **Evidence:** confirmed by source analysis; the audit's example yielded 90 planned minutes from a one-hour study block and a 30-minute meal.
- **Files / symbols:** `src/dashboard.tsx` (`Analytics`); `src/planning.ts` (`agendaForDay`); `src/planner.tsx` (Planner totals).
- **Recommended solution:** share a domain projection that distinguishes reserved study time, untimed estimates, commitments, and actual session time; label each quantity.
- **Feature area / dependencies:** Insights and study-time reporting; define semantics jointly with R08, R12, R15, R17 and historical inclusion policy.
- **Trigger:** Insights, dashboard totals, reports, or plan-duration features.
- **Targeted verification:** same synthetic tasks/blocks/sessions through Insights and Planner; linked and unlinked blocks, non-study commitments, timed vs untimed tasks, and actual time.

#### R05 · An earlier tentative exam can hide a stronger confirmed-exam priority

- **Severity / status:** P2; open.
- **Problem / consequence:** recommendations retain the first upcoming exam per topic before comparing certainty and urgency, so adding a nearer tentative exam can lower priority from a confirmed exam.
- **Evidence:** confirmed and reproduced; confirmed exam six days out ranked tier 0, then a tentative exam four days out lowered it to tier 2.
- **Files / symbols:** `src/al.ts` (`recommendations`); `src/pilot-today.tsx` (lead selection); Planner recommendation ordering.
- **Recommended solution:** score each applicable exam, select the strongest priority reason, then tie-break by date and stable IDs.
- **Feature area / dependencies:** exam planning and Today recommendations; relies on stable scope/subject references (R01/R07).
- **Trigger:** exam priority, recommendation, Today lead, or Planner ranking work.
- **Targeted verification:** multiple confirmed/tentative exams for one topic, date ties, stable result under input ordering, and matching Today/Planner order.

#### R06 · Reopening a long-note draft can overwrite a newer saved edit

- **Severity / status:** P2; open.
- **Problem / consequence:** local long-note drafts lack the baseline they were edited against. Reopening overlays old content on a newer record and submits the newer record as baseline, allowing stale content to overwrite a concurrent edit.
- **Evidence:** confirmed by source behavior; short-note drafts already demonstrate baseline/conflict handling.
- **Files / symbols:** `src/editor.tsx` (long-note draft load/save); `src/note-drafts.ts` (short-note baseline); `src/store.ts` (baseline comparison).
- **Recommended solution:** give long-note drafts equivalent baseline and conflict recovery; treat legacy drafts without baseline conservatively. Keep editor workflows separate unless a feature requires shared behavior.
- **Feature area / dependencies:** notes, offline drafts, multi-tab editing; coordinate with R21 recovery UX.
- **Trigger:** note autosave, draft continuity, editing, or offline note work.
- **Targeted verification:** stale draft after another tab saves; reload with and without baseline; conflict resolution preserves both the saved version and draft.

#### R07 · Writes can race changes to records outside their transaction

- **Severity / status:** P1 architectural weakness; partially resolved. Batch 02 added owner-only relationship version guards for topic moves, associations/revisions, assessment links/deletion, and import dependencies. Four deterministic emulator races passed. This is selective coordination, not a global lock.
- **Problem / consequence:** operations can validate snapshots then transact only known records. New dependent records can evade a transaction; imports commit separately. Distinct session starts on separate devices can still overlap, and a new block can evade a Planner preview.
- **Evidence:** source-confirmed gap; audit's specific uncoordinated races were not emulator-proven. Batch 02 reports four relationship races passing; cross-device session overlap remains explicitly unresolved.
- **Files / symbols:** `src/topic-writes.ts`; `src/store.ts` (relationship markers, transaction baselines, session/review writes); `src/workspace.tsx` (operation preflight); `firestore.rules`; `docs/ARCHITECTURE.md`.
- **Recommended solution:** keep coordination scoped to shared invariants; add a common overlap guard for sessions only if product policy is defined. Make groupwise import progress/retry explicit. Avoid a global workspace lock. Older clients/direct record writes that bypass markers remain a compatibility limit.
- **Feature area / dependencies:** concurrent editing, Focus sessions, Planner apply, imports, curriculum and assessment lifecycle. Must preserve R02 recovery and marker rules deployed with the client.
- **Trigger:** any new cross-record mutation or cross-device scheduling/concurrency feature; revisit session overlaps when accurate unique-time totals matter.
- **Targeted verification:** competing new topic link vs move/archive, mistake link vs assessment delete, import vs relationship change, two-device distinct session overlap, and concurrent block vs Planner apply; assert marker and record outcomes.

#### R08 · Plan credit can survive a change in what was studied

- **Severity / status:** P2; open.
- **Problem / consequence:** Focus can change topic without clearing/revalidating task or plan ID; Today can match by topic alone and substitute a different purpose; remaining minutes credit an ID without verifying subject/topic/purpose. A block linked on another date can hide its task.
- **Evidence:** confirmed defect; stale linked block disappearance reproduced; source paths establish remaining behavior.
- **Files / symbols:** `src/focus.tsx` (Focus setup); `src/pilot-today.tsx` (Today action); `src/planning.ts` (`agendaForDay`, `remainingTaskMinutes`).
- **Recommended solution:** resolve/validate task, block, topic, and purpose at launch and before optional completion; make generic tasks explicit; flag ambiguous legacy links and retain history.
- **Feature area / dependencies:** Focus-from-plan, Today recommendations, plan completion; share semantics with R04/R12.
- **Trigger:** contextual start, task completion, or plan credit features.
- **Targeted verification:** change topic/purpose after selection, stale/missing task ID, block on another date, generic task, and verify no unrelated task receives completion credit.

#### R09 · Planner can commit an edit and then wait indefinitely

- **Severity / status:** P2; open.
- **Problem / consequence:** `EntryForm` waits for JSON-exact listener equality. A valid disjoint concurrent merge can commit a different record, so the form never acknowledges success or provides timeout recovery.
- **Evidence:** confirmed by source; Studies has a distinct bounded confirmation path.
- **Files / symbols:** `src/planner.tsx` (`EntryForm` receipt); `src/store.ts` (task merge); `src/marks.ts` (bounded Studies confirmation).
- **Recommended solution:** use an acknowledgement contract based on ID plus committed fields/version and a bounded path to verify the record. ID alone is insufficient for edits.
- **Feature area / dependencies:** Planner edits and concurrent task editing; aligns with R03/R21 recovery semantics.
- **Trigger:** planner save UX or collaborative/concurrent edit work.
- **Targeted verification:** create receipt; disjoint concurrent edit merged; conflicting field edit; delayed listener; bounded timeout and recoverable verified outcome.

#### R10 · The first deadline is inaccessible in an empty pilot workspace

- **Severity / status:** P2; open.
- **Problem / consequence:** Today hides the deadlines section when there are no upcoming items; its only Add deadline action is inside it. Past-only deadlines are also inaccessible there; `/events` redirects to the hidden section.
- **Evidence:** confirmed in JSX and built CSS.
- **Files / symbols:** `src/today.tsx` (deadlines section); `src/main.tsx` (`/events` redirect).
- **Recommended solution:** retain visible creation and past-deadline entry points; populated list may remain collapsed. Decide separately whether event deletion/archive is needed.
- **Feature area / dependencies:** exam and milestone setup; independent of other findings.
- **Trigger:** empty-workspace onboarding or deadline/milestone improvements.
- **Targeted verification:** empty workspace, past-only events, upcoming events, keyboard discovery, and redirect destination.

#### R11 · Coverage has two write paths with different invariants

- **Severity / status:** P2; open.
- **Problem / consequence:** general coverage form uses ordinary `put` and may enable Class separately; dated row actions use deterministic IDs, conflict checks, and shared-lesson splitting. Existing attendance can cause row actions to skip a typed note. Duplicate handling and partial success vary by entry point.
- **Evidence:** confirmed source inconsistency.
- **Files / symbols:** `src/coverage.tsx`; `src/lesson-marks.ts` (`attendanceChange`); `src/pilot-map.tsx` (Studies entry point).
- **Recommended solution:** share lesson commands; distinguish recording a separate lesson from correcting one; validate intent before changing Class preference; make same-attendance note edits explicit.
- **Feature area / dependencies:** attendance, lesson history, catch-up; preserve R01 topic identity and R07 relationship checks.
- **Trigger:** attendance correction, bulk coverage, lesson note, or Class enrollment work.
- **Targeted verification:** same operation from each entry point, duplicate lesson, shared lesson split, existing note edit, conflict, and partial failure.

#### R12 · Review eligibility and budget mean different things across screens

- **Severity / status:** P2; open.
- **Problem / consequence:** Today uses full configured budget; Planner deducts saved Revising sessions and review work. Studies can create review tasks without Focus eligibility checks. A review estimate above the slot cap can show no room despite free time. Single-topic plans can use reviewMinutes for Learning/Practicing. Manual review minutes correctly do not become Focus time.
- **Evidence:** product inconsistency, source-confirmed.
- **Files / symbols:** `src/today.tsx` (review budget); `src/planning.ts` (review allocation); `src/ink-plan.tsx` (Studies plan defaults); `src/study-ui.tsx` (Focus eligibility).
- **Recommended solution:** define due, eligible-to-record-today, and planned estimate once; use purpose-specific estimates; label fresh target vs remaining budget; explain slot-cap exclusions.
- **Feature area / dependencies:** review scheduling and study plans; after R04's quantity definitions; preserve actual-session invariants.
- **Trigger:** review queue, daily budget, review estimate, or purpose-specific planning.
- **Targeted verification:** same due topics and sessions through Today, Planner, Studies and Focus; over-cap estimate; learning/practice/revision durations; manual vs actual time.

#### R13 · Assessment and mistake links have an incomplete lifecycle

- **Severity / status:** P2; relationship lifecycle resolved in Batch 02; remaining retest integration and score-format consistency are open/deferred. Do not mark the entire finding resolved.
- **Problem / consequence:** deletion now detaches linked mistakes atomically, saves former assessment ID/title, and retains retest-to-mistake links; legacy orphan links remain editable/recoverable. The editable next-retest date still has no Today queue integration, and assessment percentages are formatted differently across Context, Notebook, Results, and charts.
- **Evidence:** original relationship defect confirmed; lifecycle resolution and retest links reported by Batch 02. Deferred items are explicitly outside that scope.
- **Files / symbols:** `src/domain.ts` (mistake relationships); `src/workspace.tsx` (delete operation); `src/topic-detail.tsx` (context/retests); `src/assessments.tsx` (results formatting); `src/notebook.tsx`, `src/charts.tsx`.
- **Recommended solution:** preserve current atomic detach semantics; first clarify next-retest date meaning, then integrate a queue if useful; centralize score formatting without changing stored marks.
- **Feature area / dependencies:** assessment history, mistake practice, retest planning; coordinate with R02 backup preservation and R07 transactions.
- **Trigger:** retest scheduling, assessment reporting, or assessment lifecycle changes.
- **Targeted verification:** delete assessment with linked mistakes and retests, edit legacy orphan, export/restore, due-date ordering, and identical score display across views.

#### R14 · Studies and its picker interpret the same curriculum differently

- **Severity / status:** P2; open.
- **Problem / consequence:** `chaptersFor` and `projectTopics` parse headings differently. For `Grade-12 → First Term → Algebra`, Studies assigns `Grade-12` as chapter/no grade while picker assigns Grade 12, leaves term unset, and treats First Term as chapter. Discovery and bulk work disagree.
- **Evidence:** confirmed and reproduced.
- **Files / symbols:** `src/syllabus-view.ts` (`chaptersFor`, `projectTopics`); downstream Studies, exam and planner pickers.
- **Recommended solution:** share one parser with heading variants and unassigned-material fixtures. Explicit metadata is a later option requiring migration/UI; retain IDs and titles.
- **Feature area / dependencies:** curriculum navigation, exam scope, topic bulk planning; respect R01 subject identity.
- **Trigger:** grade/term filters, curriculum import, or picker changes.
- **Targeted verification:** same outline rendered in Studies and picker; headings with hyphens, term variants, unassigned headings, stable IDs.

#### R15 · Zero-budget Replan can describe a task as unscheduled while leaving its slot in place

- **Severity / status:** P2; resolved in the R15 follow-up from Rhythm Foundation 1A.
- **Problem / consequence:** on a zero-budget day with an unlocked timed task, preview said “No room,” emitted no changes, and left the existing slot. Preview text misrepresented the resulting plan, and zero remaining budget could still admit new recommendation candidates into the unscheduled list.
- **Evidence:** reproduced and fixed in the pure Replan calculation. With zero remaining budget, no recommendations are inserted; existing timed study remains untouched and is labelled as retained. The preview disclosure now says “Unscheduled or unchanged.” Focused unit coverage checks both an explicitly zero target and a consumed target.
- **Files / symbols:** `src/planning.ts` (Replan slot handling); `src/planner.tsx` (preview display).
- **Resolution:** retain manual schedules unchanged when no independent-study budget remains; do not auto-add recommended work; describe retained slots accurately. Clearing a slot remains an explicit user action.
- **Feature area / dependencies:** rest days and replanning; share reserved-time definitions with R04/R12.
- **Trigger:** rest-day, zero-budget, or Replan preview work.
- **Targeted verification:** `npx vitest run tests/planning.test.ts` (8/8), ESLint on the changed Planner/calculation files, and TypeScript typecheck. No full browser rerun was needed for this calculation-only correction.

#### R16 · Coverage lookups grow with unrelated history and Studies sync can stall intermittently

- **Severity / status:** P2; open. Query inefficiency is confirmed; intermittent synchronization cause remains unproven.
- **Problem / consequence:** repository queries `topicIds` with `limit(101)`, then filters kind/source in application code; unrelated records can consume the limit. Transactions reread discovered records and allow three attempts. Populated Studies marks intermittently failed to settle in audit/Batch 01 runs. Batch 01 added failure-only diagnostics; later full suites passed, and Batch 02 reported the scenario passed amid transient Firestore warnings. Passing tests do not resolve the intermittent issue.
- **Evidence:** high confidence in read pattern; medium confidence in causal attribution. Emulator back-pressure was plausible in Batch 01 (`too many pending messagings`, `NETWORK_ERROR`) but not proven to cause the stall. Do not claim production root cause.
- **Files / symbols:** `src/store.ts` (coverage query/transaction); `src/marks.ts` (queue settlement); `tests/browser/workspace.spec.ts` (populated sync scenario and failure diagnostics).
- **Recommended solution:** measure returned/retried/committed docs; narrow queries by lesson source/date only where semantics allow; retain transaction preconditions and explicit retry state. Add a maintained per-topic index only if measured query narrowing is insufficient.
- **Feature area / dependencies:** large-syllabus attendance and synchronization reliability; coordinate with R07 transaction guards and R11 write-path unification.
- **Trigger:** large curriculum/lesson growth, repeated sync stalls, or coverage query changes.
- **Targeted verification:** populated synthetic syllabus with unrelated records beyond the old query cap, rapid marks, queue settlement, retry/contention diagnostics, source/date filtering equivalence; compare isolated and full-suite outcomes.

#### R17 · Notebook repeatedly scans full session history; related views repeat the same work

- **Severity / status:** P2; open.
- **Problem / consequence:** monthly aggregation scans all sessions per day and `dayStudy` creates a one-item array per session; Insights repeats day totals and Planner recomputes agenda per day. Audit Node diagnostic medians: about 53 ms/500 sessions, 560 ms/5,000, 2.22 s/20,000 for a 31-day month. Indicative calculation timings, not browser latency.
- **Evidence:** measured scaling inefficiency, high confidence.
- **Files / symbols:** `src/notebook-data.ts` (`monthStudyData`, `dayStudy`); `src/dashboard.tsx`; `src/planner.tsx` (month view).
- **Recommended solution:** build a day/subject index in one pass and reuse it, preserving proportional midnight split and Combined Mathematics grouping; memoize on stable inputs.
- **Feature area / dependencies:** Notebook history, Insights and Planner totals; depends on R04/R12/R17 shared quantity semantics and R02 overlap inclusion policy.
- **Trigger:** larger personal history, month-view lag, or adding history charts.
- **Targeted verification:** compare old/new outputs over midnight, subject grouping, overlapping sessions, month boundaries; profile representative sizes in browser.

#### R18 · The entry bundle loads both presentations and most feature code up front

- **Severity / status:** P2; open.
- **Problem / consequence:** audit build measured 893.30 kB entry JS plus 579.54 kB preloaded Firestore JS (~1.47 MB minified/~450 kB gzip); charts separately 441.32 kB, CSS 88.61 kB. Build sizes are not first-render/network timings.
- **Evidence:** measured build-size inefficiency, high confidence.
- **Files / symbols:** `src/main.tsx` (entry imports/routes), `vite.config.ts` (chunking), `src/dashboard.tsx` (lazy chart wrappers).
- **Recommended solution:** defer route-specific Studies, Planner, Settings and legacy code where import graph permits; extract shared utilities before boundaries; keep chart split; measure cold sign-in/first navigation under throttling.
- **Feature area / dependencies:** navigation/startup performance; stage after correctness work. Avoid a speculative route architecture redesign.
- **Trigger:** startup performance work or meaningful bundle growth; use measured user impact.
- **Targeted verification:** compare production chunk graph and compressed sizes; verify lazy route loading, direct route entry, auth presentation selection, and cold navigation under throttling.

#### R19 · The browser suite no longer verifies several promised flows end to end

- **Severity / status:** P2; four deterministic failures resolved in Batch 01. Remaining coverage gaps are open: full save→export→clean-restore, cross-screen total agreement, and selected cross-tab/concurrent acknowledgement invariants are not all established by the existing unit suite. The intermittent R16 sync limitation remains separate.
- **Problem / consequence:** obsolete selectors/labels/roles had stopped four scenarios before their assertions. Batch 01 updated them and retained data assertions. Audit also identified missing integrity regression coverage beyond those four cases.
- **Evidence:** four failures confirmed in both initial audit runs; corrected scenarios passed in focused and final full Batch 01 runs (24/24). Batch 02 later reported 30 Chromium tests passing. This does not resolve missing coverage or R16.
- **Files / symbols:** `tests/browser/workspace.spec.ts`; `playwright.config.ts`; `src/ink.tsx` (popover role).
- **Recommended solution:** preserve the corrected record-level scenarios; add the smallest targeted tests as each related issue is implemented. Do not solve flaky behavior by extending timeouts alone.
- **Feature area / dependencies:** regression coverage for backups, totals, Focus, and concurrency; follows R02–R18 fixes.
- **Trigger:** any consequential persistence/business-logic change or major release checkpoint.
- **Targeted verification:** run affected browser scenarios with persisted record assertions; add clean restore, shared totals, two-tab recovery, or concurrent acknowledgement only alongside corresponding implementation. Reserve full browser/emulator suite for major release checkpoints.

### P3 — Navigation, recovery, and engineering friction

#### R20 · Several navigation affordances lose context

- **Severity / status:** P3; open.
- **Problem / consequence:** legacy `/notes` and `/mistakes` carry a `context` query not consumed by destination panels; Notebook tabs lack selected styling/`aria-current`; Planner local selected day can override a task query in the same mounted view.
- **Evidence:** source-confirmed; Notebook state also visually confirmed.
- **Files / symbols:** `src/main.tsx` (routes/Notebook tabs); `src/syllabus.tsx` (context links); `src/planner.tsx` (date selection).
- **Recommended solution:** open requested contextual panel, identify active Notebook subview accessibly, define task-link precedence.
- **Feature area / dependencies:** legacy-route compatibility, Notebook navigation, Planner deep links.
- **Trigger:** navigation refresh, deep-link, or accessibility work.
- **Targeted verification:** legacy routes with each context, active tab keyboard/screen-reader state, task query with prior local day selection.

#### R21 · Some recovery actions depend on how the record was opened

- **Severity / status:** P3; open.
- **Problem / consequence:** archived topics have no restore action; initial listener failures expose Retry but post-snapshot errors do not; frozen revision retry crossing Colombo midnight can fail the current-day check and fall back to practice, preserving the session without completing intended review.
- **Evidence:** source-confirmed behavior; midnight retry timing was not verified in Chromium.
- **Files / symbols:** `src/topic-detail.tsx` (archived topic actions); `src/workspace.tsx` (workspace error/retry states); `src/store.ts` (review date check); `src/focus.tsx` (practice fallback).
- **Recommended solution:** add retry for listener failure and clarify retry/date policy for frozen revisions. Define descendant/reference restoration behavior before adding topic unarchive.
- **Feature area / dependencies:** offline recovery, archive lifecycle, review retry; coordinate with R01/R07/R13.
- **Trigger:** archive restore, offline mode, listener recovery, or cross-midnight revision UX.
- **Targeted verification:** post-snapshot listener error and retry; archived topic with descendants/history; frozen finish retried across Colombo midnight with intended review/session preserved.

#### R22 · Presentation and tooling have avoidable maintenance overhead

- **Severity / status:** P3; open.
- **Problem / consequence:** Studies state, portal placement, selection, marks, exams and curriculum controls share a large component; generic editor/records retain retired workflow branches. Typecheck covers `src` only. Audit workstation's documented `npm` invocation was blocked by PowerShell policy; `npm.cmd` worked.
- **Evidence:** source and execution environment verified. This is maintainability/tooling friction, not an application behavior defect.
- **Files / symbols:** `src/pilot-map.tsx` (Studies component); `src/records.tsx`, `src/editor.tsx` (legacy branches); `tsconfig.json`; `package.json` scripts.
- **Recommended solution:** extract workflow boundaries when touched; add a separate typecheck target for browser tests/tool configuration if useful; document Windows `npm.cmd` invocation. Avoid repository-wide cleanup during ordinary features.
- **Feature area / dependencies:** Studies feature work, test tooling, retired UI cleanup; D01/D03 relate to candidate dead code.
- **Trigger:** substantial change to one Studies workflow, browser test configuration changes, or removal of retired routes.
- **Targeted verification:** typecheck each target; run focused feature tests and confirm current/legacy routes and backup compatibility.

## Completed scopes (retain boundaries)

- **R01 · A topic can carry history across subject boundaries — reported resolved.** Tracked topics retain academic identity; permitted unused moves remain; coverage/exam projections exclude mismatched links and Settings surfaces anomalies. Historical mismatches still need user review. Do not infer automatic repair/migration.
- **R13 lifecycle — reported resolved.** Assessment deletion atomically detaches mistakes with former assessment ID/title; retests remain attached to mistakes; existing orphans remain editable/recoverable. See open R13 items for retest queue integration and score formatting.
- **R19 deterministic browser failures — resolved.** Scoped status assertion, current revision flow, “Add to plan” label and dialog role restored their scenarios and kept data assertions. Missing broader regression coverage and R16 stay open.

## Dead-code and cleanup candidates (all outstanding)

These are audit candidates, not a mandate for a standalone cleanup. Confirm current references before removing; preserve persisted schemas and historical compatibility. Pair cleanup with related feature work, and avoid broad cleanup during ordinary features.

| ID | Candidate and evidence | Suggested timing / verification |
|---|---|---|
| **D01** | `Deck` and `trackValue` have no in-repository runtime callers. `<Records>` is mounted for session/assessment views, leaving task, block, event, problem, mistake, note, deck and goal render branches without current screen consumers. `attemptStats`, `goalProgress`, `nextReview` are coupled; some helpers remain test-used. Audit verified dead runtime paths. | P3, M, medium risk. Trim rendered inventory with route/backup regression checks. Keep legacy schemas, raw archive, and contextual note/mistake/retest editing. Files: `src/main.tsx`, `src/records.tsx`, `src/domain.ts`, domain tests. |
| **D02** | `date-fns` and `@testing-library/react` had no first-party import, script, or config consumer found. Likely unused direct dependencies, not guaranteed bundle savings. | P3, XS, low risk. Confirm references, remove declarations and regenerate lock only when dependency work is in scope; run relevant checks. `package.json`, lockfile. |
| **D03** | `WorkspaceProfile.planner` is declared/populated while route checks profile; `TopicList` props `tools`, `chapterTools`, `heading`, `filter`, `reset` had no caller; `batch` has non-insert branch while discovered callers use insert-only. | P3, S, low risk. Narrow alongside feature work; retain general batch delete path using `writeBatch`. `src/pilot.ts`, `src/topic-picker.tsx`, `src/store.ts`. |
| **D04** | Old hero CSS references `public/forge.webp` (67,734 bytes) but hero class family has no JSX consumer. `grain.svg`, `pencil.svg`, and `academic.tsx` are active; do not remove them. | P3, XS, low risk. Remove only dead hero rules/asset together after reference check; verify build and visual routes. `src/styles.css`, `public/forge.webp`. |
| **D05** | `subjectLeafOrder` has no in-repo caller; `combinedMath` is test-consumed; Analytics and Notebook separately calculate grouping. Other unused export candidates include internal `Repository` and `sameSchedule`. | Optimization, XS–S, low risk. Consolidate shared grouping before deciding which helper remains; retain test-required API or update tests with behavior. `src/al.ts`, `src/calculations.ts`, `src/dashboard.tsx`, `src/notebook-data.ts`. |

## Data integrity invariants established during stabilization

- Tracked topic subject/track identity cannot be casually changed while history or references depend on it. Existing mismatched references are surfaced; projections must not silently count them in the wrong academic context.
- Leaf-only activity and same-subject/track hierarchy rules remain enforced. Relationship-sensitive writes use owner-only relationship-version guards; deploy client and rules together. Older clients/direct writes bypassing markers remain a limitation.
- Revision schedule, review event, and optional linked focus session are updated together with sequence checking and stable event identity.
- Deleting an assessment preserves mistakes and retests: linked mistakes detach atomically and retain historical assessment identity/title.
- Backup export/preview share version support, 30 MB UTF-8 and schema/relationship checks. Restore preserves overlapping sessions and reports anomalies; merge rejects conflicts. Imports are insert-only, grouped to at most 400 records, resumable, and not atomic as a whole. A linked review history over 400 remains unresolved.
- Focus finish retry retains a frozen finish draft. Sessions persist as actual study records; planning/completion must not fabricate study time. Existing cross-device session overlap can still occur.
- Local demo records remain in IndexedDB; no synthetic study records should be represented as user history.

## Cross-cutting architectural limits and known concerns

- **Cross-device concurrent sessions:** each device may validate against a stale snapshot and both save overlapping sessions. There is no distributed session lock. Distinct overlapping records are retained.
- **Potential double counting:** restore preserves overlapping historical sessions, and totals count every saved session; overlapping minutes may be counted twice. Any deduplication policy must preserve original records and be explicit.
- **Non-atomic whole-backup restoration:** each import group commits atomically, but groups commit independently. Interrupted restore can be partial; retry from the same file recognizes existing records.
- **Historical-view inclusion differs:** the audit called out inconsistent historical session inclusion between Notebook, History, Insights and related views. Resolve policy and use shared projections before changing totals (R04/R17); do not assume current views reconcile.
- **Intermittent Studies synchronization:** remains open under R16. The emulator passed later suites, but Batch 01 observed a queue stall and transport warnings; causal attribution remains unproven. Preserve failure diagnostics and investigate with evidence rather than labeling it fixed.
- **Batch 01 diagnostic limits:** the first full run had a collector error after populated Studies assertions, then a separate concurrent-marks settle timeout; the collector was corrected. A later `22/24` run included these issues, and the final full run passed `24/24` without retries. Emulator back-pressure was plausible but unproven. Results do not establish production behavior, other browsers, assistive technology, or real-device latency.
- **Deferred R13 work:** retest date queue integration and consistent assessment score formatting were outside Batch 02 lifecycle scope.
- **Other known architecture constraints:** transaction discovery is limited by Firestore's transaction/read model; imports can overlap unrelated workspace edits between groups; Planner may miss a newly inserted block between preview and apply; query/load cost grows with whole-workspace history; older clients/direct writes can bypass relationship markers. Retain Firebase Spark and owner-only rules.

## Dependencies and practical sequencing

This is a dependency map, not a required stabilization campaign. Choose relevant work when implementing features.

| Work | Findings / ordering |
|---|---|
| Backup/recovery and historical identity | R02 depends on R01 relationship semantics and must respect R07 transaction limits. Decide >400 review recovery, partial retry UX, overlap policy, and R17 totals inclusion together. |
| Cross-record and concurrent operations | R07 guards support R01/R13 relationship integrity. New operations must use the same guard pattern. Session exclusion is a separate policy decision; it is not currently solved. |
| Plan and actual-time semantics | R04, R08, R12, R15 should share definitions of reserved time, estimate, remaining work, purpose, and completion. R17 aggregation should preserve those definitions and R02 overlap policy. |
| Curriculum and attendance | R11 write-path unification must preserve R01 topic identity and selective R07 checks. R14 shared parser affects Studies, exam selection and Planner discovery. |
| Focus and recovery | R03, R06, R09 and R21 need explicit draft ownership, baseline, acknowledgement, and retry contracts. Avoid treating listener receipt as exact object equality. |
| Tests and performance | R19 focused regression coverage should accompany fixes. R16 query tuning and R18 route splitting should be measurement-led; R17 has existing quantitative evidence. D01–D05 are staged candidates, not blockers. |

## Future feature-development policy

- Feature work may continue without first resolving every backlog item. Check related IDs before changing a workflow and address associated defects when practical and within scope.
- Do not build on known incorrect business logic. Reuse authoritative records and domain functions; preserve the invariants above. Avoid speculative abstractions and overengineering.
- Update this backlog when a finding is resolved or a significant new issue is discovered. State the scope and evidence; passing tests alone do not prove an intermittent or architectural limitation is resolved.
- Keep ordinary feature work focused; do not turn it into repository-wide cleanup. Use risk-based targeted verification. Reserve complete browser/emulator suites for consequential changes and major release checkpoints.

## Source reports

- *Trululu Comprehensive Engineering Audit* (baseline `c424167`): finding register, evidence, dead-code inventory, performance measurements, architecture and verification limitations.
- *Trululu Stabilization Batch 01 report*: four browser fixes, sync investigation/diagnostic history and verification outcomes.
- *Trululu Stabilization Batch 02 report*: completion statuses, transaction/recovery invariants, remaining >400 review limit, cross-device overlap and deferred R13 items. The report identifies itself as a preserved completion summary rather than an independently verified full implementation report; statuses here are reported results, bounded by that provenance.
