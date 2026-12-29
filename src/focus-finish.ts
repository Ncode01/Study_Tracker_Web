import { learningOf, learningStatus } from "./al";
import { dayKey } from "./calculations";
import { itemSchema, isTemporarySubjectId, itemsOf, type Item } from "./domain";
import { recoveryRemaining, taskCompleted } from "./planning";
import { commitmentOccurrences } from "./schedule";
import { recordingFocusEvidence } from "./recording-focus-status";
import type { Active, FinishCommitBundle, FinishDraft, TimerConfig } from "./timer";
import { equal } from "./equal";

export function canonicalItem(item: Item): Item {
  return JSON.parse(JSON.stringify(itemSchema.parse(item))) as Item;
}

export function samePersistedItem(first: Item | undefined, second: Item): boolean {
  return first !== undefined && equal(canonicalItem(first), canonicalItem(second));
}

export function measuredFocusSession(session: Item<"session">): Item<"session"> {
  return { ...session, recoveredTopicIds: undefined, resolved: undefined };
}

export function inspectFrozenFinish(bundle: FinishCommitBundle, records: Item[]) {
  const current = new Map(records.map((item) => [item.id, item]));
  const savedSession = current.get(bundle.session.id);
  if (savedSession && !samePersistedItem(savedSession, bundle.session))
    return samePersistedItem(savedSession, measuredFocusSession(bundle.session))
      ? "session-saved-optional-diff" as const : "session-conflict" as const;
  if (!bundle.blockedOptional && bundle.changes.every((item) => samePersistedItem(current.get(item.id), item)))
    return "all-saved" as const;
  if (savedSession) return "session-saved-optional-diff" as const;
  return "session-not-saved" as const;
}

export function focusWorkProblem(config: TimerConfig, records: Item[]) {
  const taskId = config.planId ?? config.task;
  const task = taskId && records.find((record) => record.id === taskId && record.kind === "task");
  if (taskId && (!task || task.kind !== "task" || taskCompleted(task, records) ||
    (task.subject && task.subject !== config.subject) ||
    (!task.work && task.topic !== config.topic) ||
    (task.purpose ?? "Learning") !== (config.purpose ?? "Learning") ||
    task.work?.id !== config.work?.id || task.work?.kind !== config.work?.kind ||
    (task.revisionCycle !== undefined && task.revisionCycle !== config.reviewCycle)))
    return "This plan no longer matches the selected work. Open the current item in Planner.";

  const work = config.work;
  if (work?.kind === "recovery") {
    const lesson = records.find((record) => record.id === work.id && record.kind === "lesson");
    const remaining = lesson?.kind === "lesson" && lesson.subject === config.subject
      ? recoveryRemaining(lesson, records)
      : [];
    if (!remaining.length || (config.topic && !remaining.includes(config.topic)))
      return "This lesson’s remaining scope has changed. Open the current recovery in Planner.";
  }
  if (work?.kind === "recording") {
    const change = records.find((record): record is Item<"occurrence"> =>
      record.kind === "occurrence" && record.id === work.id);
    const date = change?.placement?.date ?? change?.originalDate ?? work.id.slice(-10);
    const activity = commitmentOccurrences(records, date).find(({ id }) => id === work.id);
    const series = activity?.occurrence?.series;
    const status = series && recordingFocusEvidence(work.id, change, series,
      itemsOf(records, "session"), itemsOf(records, "subject"), itemsOf(records, "topic")).status;
    if (!series?.activity.endsWith("-recording") ||
      (series.subject && series.subject !== config.subject) ||
      change?.cancelled || change?.outcome === "skipped" ||
      change?.outcome === "completed" || status === "focus-completed")
      return "This recording is closed or no longer matches the selected work. Reopen it in Planner.";
  }
}

export function validateFocusOutcome(session: Item<"session">, records: Item[]) {
  if (session.work?.kind === "recovery" && session.recoveredTopicIds?.length) {
    const lesson = itemsOf(records, "lesson").find(({ id }) => id === session.work?.id);
    const remaining = lesson && recoveryRemaining(lesson, records);
    if (!remaining || session.recoveredTopicIds.some((id) => !remaining.includes(id)))
      throw Error("The missed lesson’s scope changed. Review its remaining scope before recording recovery.");
  }
  if (session.work?.kind === "recording" && session.resolved) {
    const change = itemsOf(records, "occurrence").find(({ id }) => id === session.work?.id);
    const series = change && itemsOf(records, "commitment").find(({ id }) => id === change.series);
    if (!change || !series || change.cancelled || change.outcome === "completed" || change.outcome === "skipped" ||
      recordingFocusEvidence(change.id, change, series, itemsOf(records, "session"),
        itemsOf(records, "subject"), itemsOf(records, "topic")).status === "focus-completed")
      throw Error("This recording has already been resolved or its occurrence changed.");
  }
}

export function freezeOrdinaryFinish(input: {
  active: Active;
  draft: FinishDraft;
  goal: string;
  archived: boolean;
  leafTopicIds: ReadonlySet<string>;
  allRecords: Item[];
}): FinishCommitBundle {
  const { active, draft, goal, archived, leafTopicIds, allRecords } = input;
  const tempSubject = isTemporarySubjectId(active.subject);
  const records = new Map(allRecords.map((record) => [record.id, record]));
  const topicRecord = records.get(active.topic ?? "");
  const sessionTopic = topicRecord?.kind === "topic" && topicRecord.track === active.track && topicRecord.subject === active.subject
    ? topicRecord
    : undefined;
  const topic = topicRecord?.kind === "topic" &&
    topicRecord.track === active.track && topicRecord.subject === active.subject &&
    leafTopicIds.has(topicRecord.id)
    ? topicRecord
    : undefined;
  const lessonRecord = active.work?.kind === "recovery"
    ? records.get(active.work.id)
    : undefined;
  const lesson = lessonRecord?.kind === "lesson" ? lessonRecord : undefined;
  const recordingRecord = active.work?.kind === "recording"
    ? records.get(active.work.id)
    : undefined;
  const recording = recordingRecord?.kind === "occurrence" ? recordingRecord : undefined;
  const recordingSeriesRecord = recording && records.get(recording.series);
  const recordingSeries = recordingSeriesRecord?.kind === "commitment"
    ? recordingSeriesRecord
    : undefined;
  const planRecord = records.get(active.planId ?? active.task ?? "");
  const plan = planRecord?.kind === "task" ? planRecord : undefined;
  const unfinishedPlan = plan && !taskCompleted(plan, allRecords) ? plan : undefined;
  const assessmentRecord = plan?.assessment ? records.get(plan.assessment) : undefined;
  const assessment = assessmentRecord?.kind === "assessment" ? assessmentRecord : undefined;
  const started = new Date(active.started).toISOString();
  const paperStudy = plan?.assessment
    ? { assessment: plan.assessment, activity: "correction" as const }
    : plan?.retestOf
      ? { assessment: plan.retestOf, activity: "retest" as const }
      : undefined;
  const session: Item<"session"> = {
    id: active.id,
    created: started,
    kind: "session",
    classification: recordingSeries?.activity === "required-recording"
      ? "formal-class"
      : "independent-study",
    work: active.work,
    paperStudy,
    recoveredTopicIds: draft.recoveredTopicIds,
    topicIds: (lesson?.topicIds ?? recording?.topicIds)?.filter((id) =>
      leafTopicIds.has(id) && records.get(id)?.kind === "topic" &&
      (records.get(id) as Item<"topic">).subject === active.subject),
    resolved: recording && draft.completePlan ? true : undefined,
    revisionCycle: !tempSubject && active.purpose === "Revising" && !draft.practice
      ? active.reviewCycle ?? active.revisionExpected
      : undefined,
    track: active.track,
    subject: active.subject,
    topic: tempSubject ? undefined : archived || sessionTopic ? active.topic : undefined,
    task: active.task,
    block: active.block,
    planId: active.planId,
    purpose: archived || tempSubject
      ? undefined
      : draft.practice
        ? "Practicing"
        : active.purpose,
    started,
    ended: draft.ended,
    seconds: draft.seconds,
    paused: draft.paused,
    intervals: draft.studyIntervals,
    mode: active.mode,
    notes: [goal, draft.notes].filter(Boolean).join("\n") || undefined,
  };
  const changes: Item[] = [session];
  const baselines: Item[] = [];
  let blockedOptional: string | undefined;
  const blockOptional = (reason: string) => {
    blockedOptional = blockedOptional ? blockedOptional + " " + reason : reason;
  };
  const completePlacement = Boolean(
    draft.completePlan && unfinishedPlan && !active.work && active.purpose !== "Revising",
  );
  if (draft.completePlan && !active.work && active.purpose !== "Revising" && !unfinishedPlan)
    blockOptional("The selected plan entry is no longer available or is already complete.");
  if (completePlacement && unfinishedPlan) {
    if (unfinishedPlan.assessment) {
      if (!assessment) {
        blockOptional("The linked assessment is no longer available.");
      } else {
        changes.push({
          ...assessment,
          correction: {
            ...assessment.correction,
            completedOn: dayKey(new Date(draft.ended)),
          },
        });
        baselines.push(unfinishedPlan, assessment);
      }
    } else {
      changes.push({ ...unfinishedPlan, completed: draft.ended });
      baselines.push(unfinishedPlan);
    }
  }
  if (!tempSubject && draft.learned && (!topic || archived || topic.schedule)) {
    blockOptional("The selected topic is no longer eligible for the requested enrollment.");
  } else if (!tempSubject && !draft.learned && draft.learning && !topic && !archived) {
    blockOptional("The selected topic is no longer an active leaf, so its requested learning status was not applied.");
  }
  if (!tempSubject && !draft.learned && draft.learning && topic && !archived && learningOf(topic) !== draft.learning) {
    changes.push({
      ...topic,
      learning: draft.learning,
      status: learningStatus(draft.learning),
    });
    baselines.push(topic);
  }
  const canonicalSession = canonicalItem(session) as Item<"session">;
  const canonicalChanges = changes.map(canonicalItem);
  const canonicalBaselines = baselines.map(canonicalItem);
  return {
    session: canonicalSession,
    changes: canonicalChanges,
    baselines: canonicalBaselines,
    blockedOptional,
  };
}
