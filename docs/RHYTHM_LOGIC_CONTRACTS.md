# Rhythm Logic Contracts (A2)

This document records the implemented contracts at A2's approved base. It is the integration boundary for later Planner, timer, revision-batch, and paper lifecycle work. A2 does not implement those interfaces' presentation or algorithms.

## Authoritative records and ownership

- A measured `session` owns one continuous execution interval and its measured seconds. Multi-topic coverage never duplicates a session or its duration.
- `topicReview` remains the authoritative per-topic revision event. A shared session can be referenced by multiple topic reviews; each topic keeps its own sequence and schedule.
- `paperPractice` represents one paper-attempt lifecycle. It has no stored status. Assessment marks, mistakes, and retests remain their own authoritative evidence.
- `lesson.attendanceMinutes` is known attended duration only. Scheduled block length is never attendance evidence.
- `task` remains a planned or outstanding obligation. Saving a session does not complete its task or change learning state.
- Identity and all records remain scoped to the signed-in configured account. Firestore rules preserve password-provider and owner-only restrictions.

## Session schema and persistence

`Item<"session">` retains its prior fields and historical mode values. `mode` now also accepts `Target` and `Exam`; `Target` requires positive `targetSeconds`, and `Exam` requires an ISO `examDeadline`. Countdown retains its legacy meaning. Optional fields are `recordingId`, `paperPracticeId`, `paperStage`, `targetSeconds`, and `examDeadline`; `paperStage` is `attempt | marking | correction`.

For new measured sessions, `topicIds` is canonical. A single selected topic is also stored in legacy `topic`; a multi-topic session has no arbitrary legacy primary topic. Every selected topic must belong to the subject. Historical records remain readable. Recording and paper references must match track, subject, and compatible activity metadata.

Workspace exports through `useWorkspace()`:

```ts
saveMeasuredSession(session: Item<"session">): Promise<void>
```

It schema- and graph-validates the record, applies existing overlap checks, and writes through `Repository.commitChanges`. The session ID is the idempotency key: an identical retry succeeds, and different content under the same ID is rejected. No academic outcome is required to save a session.

## Revision events

`ReviewInput` supports both the legacy `session?: Item<"session">` input and `sessionId?: string`. The former continues to atomically create the session with the review and preserve reciprocal `reviewId` links. The latter references an already persisted session and does not rewrite it. Both require a Revising session matching the topic's track and subject and containing that topic in its selected topics.

Multiple review events may reference one measured session. Each topic's review sequence remains independent. Review event IDs are stable idempotency keys; matching retries do not advance the schedule twice, while conflicting content is rejected. Review dates continue to use Colombo `dayKey()` semantics. Existing correction and undo transactions remain specialized and unchanged. Outcomes remain `Forgot | Struggled | Confident` (plus legacy `Learned` enrollment events).

## Paper practice

`paperPractice` is an A/L-only record with base record fields and `subject`, `title`, optional `topicIds`, `source`, `year`, `term`, `paper`, `intendedMinutes`, ISO `attemptedAt`, `assessmentId`, and ISO `correctionsReviewedAt`. `assessmentId` must identify a same-track, same-subject assessment. A paper attempt without marks does not create an assessment or score. Mistakes and retests remain the correction evidence.

Tasks and sessions may link a paper attempt with `paperPracticeId` plus `paperStage`; these require the `paper-practice` activity and compatible subject/track/topics. `paper-marking` and `paper-correction` backlog provenance points to the `paperPractice` source; matching open obligations are unique by paper and stage. Mistake provenance continues to represent individual mistake practice. The kind is excluded from the generic editor; Agent F owns the lifecycle editor and operations.

Client graph validation prevents multiple paper attempts from claiming one assessment in the current workspace. Firestore Web transactions cannot query the records collection, so two concurrent clients creating different paper attempts could race to claim the same assessment. No extra lock or collection was authorized. This is a known concurrency limitation for Agent F to preserve or resolve within the approved model.

## Attendance

Lessons accept optional `attendanceMinutes` (integer 1–1440), only when `attendance` is `attended`. It is never inferred from a block. Agent E owns attendance interaction changes; Agent G owns statistics.

## Shared academic transaction

Workspace exports through `useWorkspace()`:

```ts
commitAcademicChanges(changes: Item[], baselines: Item[], deleted?: string[]): Promise<void>
```

This validates unique IDs, baselines, item schemas, resulting graph, reference-safe deletions, and session overlap before calling `Repository.commitChanges`. The repository retains stale-baseline protection, transaction size limits, atomic create/update/delete, and retry-safe identical commits. Specialized review, catch-up, scheduling, recurring-generation, and mark operations remain specialized; this method is for compatible academic changes, not a replacement for them.

## Shared activity and scheduling contracts

`src/rhythm-contracts.ts` exports type-only boundaries using actual domain types:

```ts
ActivityLaunchContext = {
  track: Track; subject?: string; topicIds?: string[]; activityType?: ActivityType;
  purpose?: Item<"session">["purpose"]; taskId?: string; blockId?: string;
  recordingId?: string; paperPracticeId?: string;
  paperStage?: Item<"session">["paperStage"];
}
ActivityCompletionHandoff = { session: Item<"session"> }
```

The completion handoff contains a session only after it has been saved. Agent D owns the launch adapter, timer persistence, and handoff; Agent E owns optional academic outcomes. Agents B, E, F, and G consume the shared launch context rather than defining parallel payloads.

Scheduling result types are `DailyAvailability`, `FixedInterval`, `ScheduledActivity`, `FlexibleProjection`, `FreeInterval`, `RemainingStudyWorkload`, `UnallocatedActivity`, `SchedulingWarning`, `SchedulingExplanation`, `DayProjection`, and `WeekProjection`. The exact function boundaries for Agent C are:

```ts
projectDay(input: ProjectDayInput): DayProjection
projectWeek(input: ProjectWeekInput): WeekProjection
```

Their input and function types are exported as `ProjectDayInput`, `ProjectWeekInput`, `ProjectDay`, and `ProjectWeek`. They are integration types only; A2 adds no fake scheduling implementation. Agent C owns algorithms and Agent B owns Planner presentation.

## Compatibility, backup, security, and time

The item schema union, kind registry, graph validation, Firestore rule shapes/references, generic-editor registry, task provenance, deletion checks, and backup parser include the new contracts. Old backup versions remain accepted. Import preparation groups linked multi-topic review/session histories and paper/assessment records atomically; required link groups are not split into separate writes. Topic ancestry is imported before dependents. Historical dangling links are neither repaired nor deleted automatically.

Owner UID, password authentication, account isolation, Firebase Spark compatibility, and Asia/Colombo date behavior are unchanged. Rules validate record shapes and direct references but do not replace client graph validation (including every topic in an array). Linked writes enforce a 20-distinct-document security-rule access budget before batch or generic transaction writes; Firestore transaction write limits remain in force. No production migration was performed.

Existing recurrence concurrency limitations remain: the Web SDK cannot transact a collection query, so a conflicting schedule inserted after refresh and before commit is not fully protected. No recurrence exception model, global lock, external recommendation service, automatic video tracking, per-question exam database, persistent revision batch, or production migration is introduced here.

## Downstream ownership

- **B:** Planner interface consuming the shared scheduling result types.
- **C:** `projectDay` and `projectWeek` algorithms.
- **D:** activity launch adapter, timer state/freezing/recovery, measured-session save and completion handoff.
- **E:** local account-scoped revision-batch execution/recovery and attendance interactions.
- **F:** paper lifecycle operations/editor and guarded assessment linking.
- **G:** attendance statistics.

No downstream UI or algorithm is included in A2.
