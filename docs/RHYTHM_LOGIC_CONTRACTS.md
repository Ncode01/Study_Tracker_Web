# Rhythm Logic Contracts

This document records the contracts visible in the current application and the narrow extensions proposed for architect review. It does not authorize implementation of downstream workstreams.

## Authoritative academic records

- **Existing fields/functions:** `Item` variants in `src/domain.ts`; `save`, `saveLesson`, `saveMarks`, `submitTopicReview`, `markCatchUp`, `applyPlan`, `importItems` in `src/workspace.tsx`; graph validation in `validateGraph` and `validateSave`.
- **Ownership:** lessons own attendance and covered topics; topic reviews and sessions own completed review evidence; tasks own planned or outstanding work; assessments, mistakes, retests, and topic learning records remain their own evidence.
- **Valid transitions:** task open to completed; lesson attendance/caught-up topics updated explicitly; topic review appended or corrected through review operations; mistakes receive separate retest records.
- **Invariants:** never synthesize sessions from recording playback; do not infer understanding from completion; do not delete historical records during derived backlog refresh. Combined Mathematics is represented by Pure and Applied Mathematics; aggregation must deduplicate a session by its record ID.
- **Reusable transactions:** `Repository.commitChanges`, `commitMark`, `commitReview`, `correctReview`, `catchUp`; graph checks through `validateGraph`.
- **Limitations:** activity-specific completion evidence is not uniformly represented. Lesson catch-up is topic-level, while task completion is a timestamp.
- **Proposed extensions:** architect review of a minimal completion detail field or linked evidence record for non-review activities; keep legacy records readable and avoid turning task completion into mastery.

## Multi-topic session execution

- **Existing fields/functions:** session `topic`, optional `topicIds`, `activityType`, `purpose`, `seconds`, and `reviewId`; `getActivityTopicIds`, `getActivityType`, and `submitTopicReview`.
- **Ownership:** one session record owns one measured time interval, even when it covers multiple topics. Topic review events remain per-topic authoritative evidence.
- **Valid transitions:** active timer to one completed session; review completion uses the existing review transaction.
- **Invariants:** one session contributes elapsed time once; selected topics must be compatible with its subject; Combined Mathematics rollups must count the session once.
- **Reusable transactions:** `commitReview` can atomically save a review with its linked session; `commitChanges` handles compatible multi-record changes.
- **Limitations:** the timer and review flow do not define an execution protocol for a set of topics.
- **Proposed extensions:** architect review of one session with a selected topic set and explicit per-topic outcomes, without cloning measured seconds across topics.

## Stopwatch, target-duration, and exam timer modes

- **Existing fields/functions:** `createTimer`, session `started`, `ended`, `seconds`, and `paused`; planner task estimates and exam dates.
- **Ownership:** the session owns measured focus time; task estimates and exam schedules are planning data.
- **Valid transitions:** timer start, pause/resume, stop, then session persistence.
- **Invariants:** target duration and exam countdown never become measured time; paused seconds are excluded from focus seconds.
- **Reusable transactions:** session saves use `save`/`validateSave`; overlapping sessions are rejected.
- **Limitations:** no persisted mode distinguishes stopwatch, target duration, or exam timing.
- **Proposed extensions:** architect review of an optional backward-compatible timer mode and target metadata. Preserve old sessions as stopwatch-compatible records.

## Revision batch execution

- **Existing fields/functions:** topic `schedule` and `revisionSeq`; `dueRevisions`, `submitTopicReview`, `correctTopicReview`, and topic review event records.
- **Ownership:** each review event and its topic schedule are authoritative; a batch is only an execution grouping.
- **Valid transitions:** each topic is reviewed independently and advances its own schedule; corrections use the existing event correction path.
- **Invariants:** one batch does not merge topic histories or imply identical outcomes.
- **Reusable transactions:** `commitReview` and `correctReview`.
- **Limitations:** no durable batch record or partial batch state exists.
- **Proposed extensions:** architect review of ephemeral batching first; only persist a batch identifier if recovery needs it.

## Recording continuation

- **Existing fields/functions:** recording `lessonId`, optional URL, `durationSeconds`, `watchedSeconds`, `playbackRate`, and `extraLearningMinutes`; `playbackProgress`, `remainingStudyMinutes`; lesson `caughtUpTopicIds`.
- **Ownership:** recording owns playback estimates; lesson owns explicit topic catch-up; session owns measured study time.
- **Valid transitions:** playback seconds may be explicitly corrected within duration; lesson topics are marked caught up separately.
- **Invariants:** playback never creates study sessions, attendance, or catch-up; changing unrelated recording fields preserves exact duration and estimates.
- **Reusable transactions:** `save` plus `validateGraph`; catch-up uses `repo.catchUp`.
- **Limitations:** playback progress is manually recorded; there is no resumable player session.
- **Proposed extensions:** architect review before adding continuation checkpoints or automatic player integration.

## Paper attempt, marking, and correction

- **Existing fields/functions:** assessment records and `marks.ts` queue; mistakes and retests are separate records.
- **Ownership:** assessment owns paper score and metadata; mistake owns a recorded error; retest owns later outcome.
- **Valid transitions:** an assessment can be edited; mistakes and retests are appended independently.
- **Invariants:** planned duration is not measured time; score correction must not erase the original mistake/retest history.
- **Reusable transactions:** `commitChanges` for guarded changes; `commitReview` is review-specific and should not be repurposed.
- **Limitations:** no staged paper attempt lifecycle or mark-by-question record exists.
- **Proposed extensions:** architect review of optional attempt and correction records with explicit links to the assessment; retain current assessment imports.

## Statistics and time semantics

- **Existing fields/functions:** session `seconds` and `paused`; task `minutes`; planner blocks and estimates; `calculations.ts`, `charts.tsx`, and activity metadata.
- **Ownership:** sessions own measured time. Tasks, blocks, and recording estimates own planned/projected/scheduled time only.
- **Valid transitions:** measured time appears only after a session is saved; scheduled attendance remains a block until explicitly recorded as a lesson.
- **Invariants:** classify measured sessions by activity type; do not count a multi-topic session more than once; planned, projected, scheduled, and measured minutes remain separate; scheduled attendance is not study time.
- **Reusable transactions:** `validateGraph` and session persistence; lesson/block attendance linkage is validated as a graph.
- **Limitations:** older sessions may lack activity type and require conservative legacy classification.
- **Proposed extensions:** architect review of shared statistic classifiers and a documented legacy fallback before changing dashboards.

## Transactional scheduling and recurring commitments

- **Existing fields/functions:** task date/start/slot/lock, block date/time/minutes, `validatePlanChanges`, `Repository.applyPlan`, `commitChanges`, `previewOccurrences`, and deterministic `occurrenceId`.
- **Ownership:** task owns study plan; block owns scheduled attendance/commitment; series owns future recurrence configuration; generated blocks remain independent records.
- **Valid transitions:** save a series independently; preview a maximum 31-day window; atomically save a series with newly generated blocks after fresh conflict validation; archive a series without deleting occurrences.
- **Invariants:** series edits preserve old occurrence records; explicit empty skip lists clear previous values; generated IDs remain deterministic; only current proposed IDs are written.
- **Reusable transactions:** `Repository.generateCommitments` and `Repository.commitChanges` use Firestore transactions. Generation refreshes server records, recomputes conflicts, and reads the series plus relevant scheduled records in the transaction before writes.
- **Limitations:** Firestore Web SDK transactions cannot transact a collection query. A new conflicting record inserted after the server refresh and before the transaction is not fully protected against. Existing block/task constraints remain in `validatePlanChanges`.
- **Proposed extensions:** architect review before adding recurrence exceptions, bulk rescheduling, or a different conflict policy.

## Academic backlog provenance

- **Existing fields/functions:** task `backlogSource`, `recordingId`, activity metadata; `buildBacklog`, `sameBacklogSource`, and `validateGraph`.
- **Ownership:** backlog entries are derived suggestions; tasks remain user-owned records. Provenance identifies the academic source and obligation; current title/date are editable task fields.
- **Valid transitions:** editing or rescheduling a task retains compatible provenance; changing subject, selected topics, or activity type detaches incompatible provenance; old `lesson` provenance remains readable.
- **Invariants:** recording watch and lesson catch-up use distinct provenance kinds; playback completion cannot satisfy catch-up; open tasks are not silently removed; ambiguous legacy matches stay conservative; coverage by an open task is distinct from dated scheduled coverage.
- **Reusable transactions:** `save` and `validateGraph`; new task duplicates are checked in Planner and derived backlog matching.
- **Limitations:** legacy task matching cannot prove intent where old records lack provenance; grouped topic suggestions do not create academic source records.
- **Proposed extensions:** architect review of per-topic task completion and scheduled coverage semantics before introducing more provenance fields.

## Owner-only Firestore validation and compatibility

- **Existing fields/functions:** `isOwner`, `valid`, record-shape predicates in `firestore.rules`; `itemSchema`, `validateGraph`, `prepareImport`, and `SnapshotCache`.
- **Ownership:** account UID determines the record collection; record ID must match the document ID. The owner's workspace remains private.
- **Valid transitions:** schema-compatible backup import, graph validation, explicit detachment, archive instead of unsafe deletion when history refers to a topic.
- **Invariants:** retain password-provider and configured owner restrictions; do not migrate or delete historical records automatically; maintain Firebase Spark compatibility and Colombo date keys.
- **Reusable transactions:** `commitChanges` validates baselines and writes changes/deletions together; topic history uses dedicated operations.
- **Limitations:** Firestore rules can check field shape and linked documents but do not replace full client graph validation, especially for every member of multi-topic arrays. Legacy records may omit newer metadata.
- **Proposed extensions:** architect review of server-side validation coverage and a compatibility matrix before any schema migration. Keep import parsing backward-compatible.
