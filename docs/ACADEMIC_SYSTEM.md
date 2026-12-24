# Academic system contracts

This reference describes the current implementation contracts shared by StudyForge's academic surfaces. It complements [DATA_MODEL.md](DATA_MODEL.md), [ACADEMIC_JOURNEY.md](ACADEMIC_JOURNEY.md), and [ARCHITECTURE.md](ARCHITECTURE.md); it is not a release checklist or a claim of complete syllabus coverage.

## Curriculum and personal evidence

The static Journey catalog describes curriculum routes, concepts, cited source material, and proposed prerequisite relationships. It is not a learner record. Personal subjects, topics, lessons, attendance, learning status, review schedule, sessions, assessments, commitments, occurrences, and tasks are separate persisted records. A catalog concept can be explored without a matching live topic; the app does not create a topic or mastery evidence from catalog membership. Missing prerequisite research stays unresolved rather than implying readiness.

Teacher coverage and personal understanding are independent. A lesson records class date, series/occurrence when linked, scope, attendance, resource, and recovery information. Missed attendance remains historical. `recoveryRemaining` derives the still-open scope from the missed lesson's topic IDs, explicit catch-up IDs, and topics recorded in recovery sessions; partial catch-up leaves the other scope open. Dismissing recovery is explicit. Later attendance does not rewrite the missed lesson.

## Stable workload identity

Today and Planner project obligations from their source records through `pendingAcademicWork`; tasks place obligations but do not replace their identity. The principal identities are:

| Work | Identity used by the workload |
| --- | --- |
| Ordinary planned study | Task ID |
| Lesson recovery | Lesson ID (`work.kind = recovery`) |
| Required or optional recurring recording | Occurrence ID (`work.kind = recording`) |
| Paper correction | Assessment ID |
| Topic revision | Topic ID and current revision cycle |

Placement, remaining estimate, and completion are derived against these links and actual session evidence. A generic task is not evidence for a recovery or recording obligation. Planner persists a missing recording occurrence before starting Focus so the session can retain the occurrence identity.

## Study accounting

Plans and time blocks describe intended work; they are not completed study. Saved sessions carry or inherit a classification: independent study, formal class, supervised paper, or logistics. Old saved sessions without a classification remain historical independent study. Logistics is excluded from study-time credit.

Actual session time is credited from active intervals when available, otherwise apportioned over the recorded window. Reports clip time to Colombo calendar days. Overlapping session time is credited once, with exact intervals preferred, then active-time density and a stable ID tie-break. Both source records remain available for history and correction. Date-only occurrence minutes contribute only the balance not already covered by timed evidence for the same recording.

Independent study drives the Notebook calendar, subject totals, study days, averages and targets, and the independent-study share of subject balance. Formal instruction and supervised-paper time remain separately classified recorded study; they do not inflate independent-study totals. Combined Mathematics is a reporting group over its Pure and Applied Mathematics subjects, not an additional tracked subject. `study-time.ts` is the shared classification and overlap-credit implementation.

## Revision and assessment lifecycle

Revision placements and sessions are tied to the topic's current cycle (`revisionCycleOf`). Early completion resolves the old placement; partial cycle time leaves work open. Review and enrollment update the topic schedule and linked review evidence through the revision workflow with expected-state checks and the existing interval policy. A review does not count toward a different topic or cycle.

Written recurring papers use occurrence records for scheduling and an assessment record for the result. Missing score/maximum marks remain pending. Corrections and retests retain the assessment identity through their tasks and sessions; completing a correction updates its assessment. Mistakes keep their assessment links unless an explicit supported detach path is used. See the assessment and occurrence schema in `domain.ts` and the transaction checks in `store.ts`.

## Shared projections and writes

Planner, Today, and Journey use the canonical workload projection and link back to its existing task, occurrence, lesson, assessment, or topic-cycle identity. Journey adds catalog navigation and prerequisite context; it does not supersede class coverage, revision scheduling, or Focus validation. Focus launch validates the selected subject/topic and checks active or recoverable sessions and revision-cycle context.

Journey batch previews use `workspace.saveJourneyPlan`, which validates the authoritative Journey intent and calls `repo.commitChanges` with that intent. Planner previews use `applyPlan`, which calls `commitChanges` with plan revalidation enabled. Both compare captured records and expected baselines transactionally. Ordinary Focus completion uses `saveAcademic` for the separate frozen completion bundle. Stale baselines fail instead of silently replacing a concurrent edit. Focus freezes its measured session and selected optional outcomes in an owner-scoped local `FinishDraft` bundle before writing. The bundle is retry state, not a persisted academic record type. `commitChanges` applies session plus eligible selected topic/placement changes atomically against raw baselines; retries reuse the frozen payload. Review/enrollment uses its separate canonical revision transaction.

Pending paper marks are a separate derived results queue. It lists due, unscored assessments and written paper occurrences without linked assessments, and opens the assessment editor to record marks. It does not create study workload or consume study budget.

## Limits and further reading

- Curriculum coverage and inferred prerequisite edges remain incomplete; see [ACADEMIC_JOURNEY.md](ACADEMIC_JOURNEY.md). An absent edge is not proof that a prerequisite is satisfied.
- Recurring paper and recording workload enumerates relevant explicit rule dates from each rule's `from` date through the earliest of its `until` date, the day before the next rule starts, and today plus six days. Persisted occurrences are also included at their effective dates. This can expand long historical rule ranges; editing a series rule can therefore change derived virtual history. Unknown attendance and results remain unknown: virtual occurrences do not fabricate outcomes.
- Local stale-write checks do not establish a distributed sync protocol. The Studies synchronization risk recorded as R16 in [EXECUTION_LEDGER.md](EXECUTION_LEDGER.md) remains unresolved.
- This document does not certify broad browser, mobile, authentication, or production release behavior. Existing environment and verification notes remain in [DATA_MODEL.md](DATA_MODEL.md) and [EXECUTION_LEDGER.md](EXECUTION_LEDGER.md).
## Term 2 readiness and daily study

Journey and Today use same-subject prerequisite paths with Practicing and Confident treated as ready. A known missed lesson, current revision or recording retains its workload identity during recovery planning. Planner and Today link standalone missed classes with empty scope to the existing coverage form. These remain attendance records until taught topics are entered.

Focus preserves a frozen session ID, intervals and context across save retries. Revision and enrollment retry the frozen session and outcome through the existing atomic review transaction. A newer cycle rejects stale completion. For missed class and recording completion, the write checks current canonical state before crediting recovered scope or resolution. Losing the outcome race leaves an explicit measured-time save available. Formal recording time follows the established classification.

The intermittent Studies synchronization issue (R16) remains open. Manual catch-up writes now share the agenda guard used by academic completion. This preserves transaction ordering where those writes contend. Cross-device active timer ownership still requires separate work.

## Notebook measurement

Notebook reads the canonical Journey catalog and the same Studies, Focus, review and Planner records as the other academic views. Independent readiness, teaching coverage, successful revision rounds and due review obligations have distinct denominators and sources. Lesson absence does not negate taught scope. Curriculum periods and estimated independent hours remain separate. See [Notebook Intelligence](NOTEBOOK_INTELLIGENCE.md) for the weighted scope, target pace and attribution policies.
