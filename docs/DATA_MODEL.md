# Trululu academic data model

## Records and identity

| Record | Authoritative facts and relationships |
| --- | --- |
| Subject and topic | Four A/L subjects retain their IDs. Topics retain parent and prerequisite IDs, personal learning state and optional revision state. Combined Mathematics is a reporting group over Pure and Applied Mathematics. |
| Routine and planner day | Preferences hold the reusable routine and date-specific day-type exceptions. A planner day stores the student's confirmed window and budget. Planner derives free time from the routine, commitments and travel. |
| Commitment and occurrence | A series holds rules by effective date. An occurrence ID combines the series ID and original Colombo date. Placement, cancellation, outcomes and explicit execution belong to that occurrence. Moving it preserves its original date and future recurrences. |
| Lesson | Records dated school or tuition coverage. A linked tuition lesson inherits attendance from its occurrence. Its scope, recovery estimate, resource and explicit dismissal are independent of both attendance and personal learning. |
| Work and placement | Standalone work lives in a task. Recovery uses the lesson ID, recurring recording and paper use the occurrence ID, correction uses the assessment ID, and revision uses topic ID plus a stable cycle number. A task can place one derived obligation. The workload joins sources, placements and actual evidence at read time. |
| Session and review | Timed and manual study use the session ledger. Each session can retain its placement, purpose, classification, topic scope and source. Timed corrections and retests retain their assessment ID even if a placement is cleared. Timed recovery stores the explicitly recovered topics. Recording completion requires an explicit finish. A review event and the topic's current schedule advance together. |
| Assessment | A written recurring paper stores a result under `result-<occurrence-id>`, with optional paired marks and a correction state. An optional retest task links to the result. Existing mistake and retest evidence keeps its original IDs. |

## Lifecycle and compatibility

- Missed work stays open until the affected scope is recovered or the student explicitly dismisses it. Recovering some scope leaves the remainder open and preserves the original attendance. A later class is separate evidence. Recurring paper and recording workload enumerates explicit rule dates from each rule's `from` through the earliest of `until`, the day before the next rule starts, and today plus six days, and also includes persisted occurrences at their effective dates. Long historical ranges can expand substantially, and changing a series rule can affect derived virtual history. Unknown attendance or results are not inferred or fabricated.
- A review placement identifies one cycle. Completing it early keeps the old plan visible as resolved and opens one new cycle. Partial revision time leaves the cycle open. Review and enrollment use the existing interval policy, student-approved dates and transactional sequence checks.
- Retried ordinary Focus saves reuse the frozen session ID and selected completion choices from a local `FinishDraft` bundle. The bundle is not persisted as academic schema. Session plus eligible selected topic or placement updates are committed against raw expected baselines; linked revision or enrollment uses its separate review workflow to save the event, topic and session together.
- The schema adds optional fields to version 3 backups. Import validates academic relationships. Existing revision placements without an explicit cycle retain their original task semantics. Old sessions preserve their active duration and recorded window. Old written occurrences appear in the paper ledger with pending marks and can be opened to initialize their result.
- Routine days do not create attendance or study history. Imported, restored and live changes preserve existing IDs. Firebase remains owner-scoped and Spark-compatible.

## Accounting

Planner, Today and the Notebook calendar, subject totals, days, averages and targets use independent study as the primary measure. Historical catch-up uses independent time. Compulsory recordings count as formal instruction. Supervised papers and formal instruction are separately classified recorded study, not independent study. Planned blocks and logistics contribute zero study time; the classification totals are additive components, not extra time to add on top of credited session and occurrence time.

Focus records active intervals when reliable. Reporting clips those intervals at Colombo midnight. For older sessions, reporting apportions known active seconds over the recorded window and the timeline labels the missing interval detail. When timed records overlap, reporting assigns each covered instant once, preferring exact evidence, then greater active-time density and finally a stable session ID. Both records remain available in Study history for correction. Dated occurrence minutes without timestamps can contribute secondary credit. Where the same recording has timed and date-only evidence, only the uncovered balance from the date-only entry is added.

Recommendations preserve practicing or confident prerequisite readiness and use available study time and recent subject balance. The student chooses what to schedule and previews any automatic replan before it is applied.

## Local review

From this worktree, run `npm.cmd ci` and `npm.cmd run dev` in PowerShell. For a configured workspace, provide the existing ignored `.env.local` Firebase settings and sign in with the configured account.

The browser tests use a separate Firebase demo project in disposable local emulators. The browser cache uses IndexedDB. With Java and Chromium available, run `npm.cmd run test:e2e`. Set `INK_TEST_PATTERN` to `MVP` for the sprint journeys or set `STUDYFORGE_CHROMIUM` to your Chromium executable if Playwright's bundled browser is unavailable. The cases generate screenshots inside `test-results`.
## Unknown lesson scope and Focus retry

An existing `lesson` may have an empty `topicIds` array when a standalone class was marked missed or attendance is unknown. Such a record cannot have recovered topics or a recovery dismissal. Adding taught topics updates that same lesson and exposes any outstanding recovery under the existing lesson identity. Linked tuition occurrences continue to store attendance on the occurrence and scope on the associated lesson. The owner-only rules accept the additional standalone state.

The optional `reviewSave` field exists only in the workspace's local timer draft. It keeps the expected sequence, recall or enrollment outcome and exact session for a retry. Firestore stores the existing session, revision event and topic schedule atomically. Existing backup records and persisted identifiers use the existing shapes.

## Notebook Intelligence records

| Record | Facts retained |
| --- | --- |
| Learning evidence | A transactionally recorded learning-state transition with topic identity, observed timestamp, before/after states, source, and optional curriculum and Focus references. |
| Learning baseline | One owner-scoped observation of curriculum readiness when historical tracking begins. |
| Academic target | An immutable revision with the exact weighted leaf scope, required progress, observed starting state, capacity trajectory inputs and assumptions. |

These records round-trip in version 3 backups. The workspace derives analytics from existing evidence. See [Notebook Intelligence](NOTEBOOK_INTELLIGENCE.md) for formulas and recovery behavior.

## Android `lesson.caughtUpDates` (optional)

- **`lesson.caughtUpDates` (`Map<topicId, YYYY-MM-DD>`, optional)**: written by Android when a missed topic is marked caught up (`markTopicCaughtUp` or Focus `markCaughtUp`). Keeps `firestore.rules` valid (no `hasOnly` on `lesson`) and stays backward-compatible with Web's Zod schema (default strip mode). Legacy `caughtUpTopicIds` entries without a saved date are still counted as caught up as of `today` so the Catch-up burndown chart drops visibly on `today` instead of retroactively flattening past missed debt.
