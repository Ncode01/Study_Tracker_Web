import { learningOf, learningStatus } from "./al";
import { dayKey } from "./calculations";
import { itemSchema, type Item } from "./domain";
import { taskCompleted } from "./planning";
import type { Active, FinishCommitBundle, FinishDraft } from "./timer";
import { equal } from "./equal";

export function canonicalItem(item: Item): Item {
  return JSON.parse(JSON.stringify(itemSchema.parse(item))) as Item;
}

export function samePersistedItem(first: Item | undefined, second: Item): boolean {
  return first !== undefined && equal(canonicalItem(first), canonicalItem(second));
}

export function inspectFrozenFinish(bundle: FinishCommitBundle, records: Item[]) {
  const current = new Map(records.map((item) => [item.id, item]));
  const savedSession = current.get(bundle.session.id);
  if (savedSession && !samePersistedItem(savedSession, bundle.session)) return "session-conflict" as const;
  if (!bundle.blockedOptional && bundle.changes.every((item) => samePersistedItem(current.get(item.id), item)))
    return "all-saved" as const;
  if (savedSession) return "session-saved-optional-diff" as const;
  return "session-not-saved" as const;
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
    revisionCycle: active.purpose === "Revising" && !draft.practice
      ? active.reviewCycle ?? active.revisionExpected
      : undefined,
    track: active.track,
    subject: active.subject,
    topic: archived || sessionTopic ? active.topic : undefined,
    task: active.task,
    block: active.block,
    planId: active.planId,
    purpose: archived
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
  if (draft.learned && (!topic || archived || topic.schedule)) {
    blockOptional("The selected topic is no longer eligible for the requested enrollment.");
  } else if (!draft.learned && draft.learning && !topic && !archived) {
    blockOptional("The selected topic is no longer an active leaf, so its requested learning status was not applied.");
  }
  if (!draft.learned && draft.learning && topic && !archived && learningOf(topic) !== draft.learning) {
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
