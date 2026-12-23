import { learningOf, learningStatus } from "./al";
import { dayKey } from "./calculations";
import type { Item } from "./domain";
import { taskCompleted } from "./planning";
import type { Active, FinishCommitBundle, FinishDraft } from "./timer";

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
  const topic = topicRecord?.kind === "topic" && leafTopicIds.has(topicRecord.id)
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
  const plan = planRecord?.kind === "task" && !taskCompleted(planRecord, allRecords)
    ? planRecord
    : undefined;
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
    topic: archived || topic ? active.topic : undefined,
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
  const completePlacement = Boolean(
    draft.completePlan && plan && !active.work && active.purpose !== "Revising",
  );
  if (completePlacement && plan) {
    if (plan.assessment) {
      if (!assessment) throw new Error("The linked assessment is unavailable.");
      changes.push({
        ...assessment,
        correction: {
          ...assessment.correction,
          completedOn: dayKey(new Date(draft.ended)),
        },
      });
      baselines.push(assessment);
    } else {
      changes.push({ ...plan, completed: draft.ended });
      baselines.push(plan);
    }
  }
  if (!draft.learned && draft.learning && topic && !archived && learningOf(topic) !== draft.learning) {
    changes.push({
      ...topic,
      learning: draft.learning,
      status: learningStatus(draft.learning),
    });
    baselines.push(topic);
  }
  return { session, changes, baselines };
}
