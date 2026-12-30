# Data Model & Study Accounting

The machine-readable source of truth for schema version, enums, subjects, review intervals, and all **27 record kinds** is [`shared/schema/contract.json`](../../shared/schema/contract.json). Both Web (`src/domain.ts`) and Android (`apps/android/lib/models/record_models.dart`) validate against [`shared/schema/parity_fixtures.json`](../../shared/schema/parity_fixtures.json).

## Canonical Constants

- **Schema version:** `3`
- **Firestore path:** `users/{uid}/records/{recordId}`
- **Timezone:** `Asia/Colombo` (fixed UTC `+05:30`)
- **Tracks:** `al-2028` (active), `ai-olympiads` (read-only legacy archive)
- **Default subjects:** `al-2028-subject-0` (Pure Mathematics), `al-2028-subject-1` (Applied Mathematics), `al-2028-subject-2` (Physics), `al-2028-subject-3` (Chemistry)
- **Default review intervals:** `[1, 3, 7, 14, 30, 60, 90]` days (max `365`)
- **27 record kinds:** `subject`, `topic`, `session`, `task`, `block`, `event`, `assessment`, `problem`, `attempt`, `mistake`, `retest`, `note`, `deck`, `card`, `review`, `goal`, `lesson`, `exam`, `topicReview`, `plannerDay`, `milestone`, `preferences`, `commitment`, `occurrence`, `learningEvidence`, `learningBaseline`, `academicTarget`

## Record Roles & Relationships

| Group | Records | Authoritative Facts & Identity |
| --- | --- | --- |
| Curriculum & topics | `subject`, `topic` | Four A/L subjects retain fixed IDs. Topics keep `parent`, prerequisite IDs, `learning` status, optional `schedule` / `revisionSeq`, and optional `archived`. Leaf topics are required for lessons, exam scopes, reviews, milestones, and purpose-linked sessions. |
| Routine & planning | `preferences`, `plannerDay`, `milestone`, `task`, `block`, `event` | `preferences` (`al-preferences`) stores targets, budgets, intervals, routine, and date-keyed day-type overrides (`school`, `absent`, `holiday`, `free`, `rest`, `custom`). `plannerDay` stores explicitly confirmed availability — routine windows never auto-create confirmed days or study records. |
| Commitments & classes | `commitment`, `occurrence`, `lesson` | A `commitment` defines recurring rules by effective date. An `occurrence` ID combines series ID + original Colombo date. A `lesson` tracks dated school/tuition taught scope (`topicIds`, up to 300; may be empty for standalone missed/unknown classes). Linked tuition lessons inherit attendance from their `occurrence`. |
| Study & reviews | `session`, `topicReview` | Timed or manual study sessions with optional `intervals[]`, `classification`, `purpose`, `planId`, `reviewId`, and recovered topic IDs. `topicReview` advances `topic.schedule` and `revisionSeq` atomically with a stable event ID. |
| Exams & assessments | `exam`, `assessment`, `mistake`, `retest` | `exam` stores explicit `topicIds` (up to 500) and `scopeStatus` (`unknown`, `tentative`, `confirmed`). Written recurring papers store results under `result-<occurrence-id>`. Deleting an assessment atomically detaches mistakes while preserving historical assessment ID/title. |
| Analytics & targets | `learningEvidence`, `learningBaseline`, `academicTarget` | Append-only / immutable records powering Notebook Intelligence historical transitions, baseline snapshots, and versioned target forecasts. |
| Legacy archive | `problem`, `attempt`, `note`, `deck`, `card`, `review`, `goal` | Preserved for lossless Backup v1/v2/v3 import/export and read-only Settings archive. |

### Temporary Subject Convention (`al-2028-temp-ai-olympiad`)

- **ID / metadata:** `al-2028-temp-ai-olympiad` (`AI Olympiad`, `track: 'al-2028'`, optional `temporary: true`, `until: '2027-01-24'`).
- **Scope:** Allowed **only** on `subject`, `task`, `block`, and `session` records (via `workspaceItems` on Web / `AlCalculations.workspaceOnly` on Android). It stays excluded from `alItems` / `alOnly`, Syllabus, Academic Journey, spaced repetition, lessons, exams, and A/L Catch-up analytics.
- **Accounting:** Focus sessions log with `classification: 'independent-study'` (no topic, no purpose) and count toward total study time under `Other` (`#91AB91`). Using `track: 'al-2028'` keeps full compatibility with existing `firestore.rules` without rules changes.
- **Expiry:** Offered in Planner task creation and Focus selectors through `2027-01-24` inclusive (`Asia/Colombo`), while historical sessions and tasks remain intact afterward.

### Optional Cross-Platform Field: `lesson.caughtUpDates`

- **Shape:** `caughtUpDates?: Record<topicId, YYYY-MM-DD>` (optional map on `lesson`).
- Written by both Android (`markTopicCaughtUp`, Focus `markCaughtUp`) and Web (`catchUp` in `src/store.ts`) when a missed topic is marked caught up, and pruned automatically when `topicIds` shrinks on Android `updateLesson`.
- Declared as optional in `src/domain.ts` (`models.lesson`) so Web saves and Backup v3 exports preserve per-date catch-up attribution without stripping it. Permitted by `firestore.rules` (no `hasOnly` on `lesson`).
- Legacy `caughtUpTopicIds` entries without a saved date are credited as caught up as of `today` so Catch-up burndown charts drop on the current date instead of retroactively erasing past missed debt.

## Canonical Workload Identity

Today and Planner derive pending academic work from source records (`pendingAcademicWork` on Web) — tasks place obligations without replacing their identity:

| Work Type | Canonical Identity |
| --- | --- |
| Ordinary planned study | `task.id` |
| Lesson recovery | `lesson.id` (`work.kind = recovery`) |
| Recurring recording | `occurrence.id` (`work.kind = recording`) |
| Paper correction | `assessment.id` |
| Topic revision | `topic.id` + current revision cycle (`revisionCycleOf`) |

Missed attendance stays historical; `recoveryRemaining` subtracts explicit catch-up IDs and recovery session topics while leaving remaining scope open. Later classes do not erase prior absences. Dismissing recovery is explicit.

## Study Time Classification & Accounting

Implemented identically by `src/study-time.ts` (Web) and `AlCalculations.sessionSecondsInWindow` (Android):

| Classification | Counts as Study Time? | Primary Reporting Role |
| --- | --- | --- |
| `independent-study` | Yes | Drives daily totals, streaks, targets, Notebook calendar, Catch-up velocity, and averages. Legacy sessions without a classification default here. |
| `formal-class` | Yes (separate track) | Compulsory recordings / formal instruction; does not inflate independent study totals. |
| `supervised-paper` | Yes (separate track) | Timed supervised papers; tracked separately from independent study. |
| `logistics` | No (`0` credit) | Commute, setup, or admin; excluded from study credit. |

### Exact Interval Clipping & Overlap Deduplication
1. **Exact intervals preferred:** When a session persists `intervals[]`, reporting clips each active span directly against half-open `Asia/Colombo` calendar day windows (handling midnight splits accurately).
2. **Proportional fallback:** Older sessions without `intervals[]` apportion known active seconds across `[started, ended]`.
3. **Single-credit overlap rule:** Overlapping timed instants are credited **once**, preferring exact interval evidence, then higher active-time density, then stable session ID tie-break. Original records remain intact for history and correction.
4. **Date-only recordings:** Un-timestamped occurrence minutes contribute only the uncovered balance not already matched by timed session evidence for the same recording.

## Spaced Repetition Policy

- Enrolling a topic (`Learned`) schedules stage `0` for tomorrow (`+interval[0]`).
- Outcomes: `Forgot` resets to stage `0`; `Struggled` steps back one stage; `Confident` advances one stage (capped at stage `6`, max `365` days).
- Correcting the latest review updates in place without appending a duplicate review.
- `Practicing` and `Confident` meet the prerequisite readiness threshold in Journey and recommendations.
