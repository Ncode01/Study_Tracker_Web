import type { Item } from "./domain";
import type { ActivityCompletionHandoff, ActivityLaunchContext } from "./rhythm-contracts";
import type { TimerConfig } from "./timer";

export type ActivityFocusLaunchState = { activityContext: ActivityLaunchContext };

/** Pass this as router state while navigating to `/timer` from any activity entry point. */
export function activityFocusLaunchState(
  activityContext: ActivityLaunchContext,
): ActivityFocusLaunchState {
  return { activityContext };
}

export function deadlineToLocalInput(deadline?: string): string {
  if (!deadline) return "";
  const date = new Date(deadline);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Applies the shared launch payload while preserving timer preferences and legacy fields. */
export function applyActivityLaunchContext(
  config: TimerConfig,
  context: ActivityLaunchContext,
): TimerConfig {
  return {
    ...config,
    ...context,
    topic: context.topicIds?.length === 1 ? context.topicIds[0] : undefined,
    topicIds: context.topicIds ? [...new Set(context.topicIds)] : [],
    task: context.taskId,
    block: context.blockId,
  };
}

export function createMeasuredSession(input: {
  active: TimerConfig & { id: string; started: number; workspace: string };
  finish: { ended: string; seconds: number; paused: number; notes?: string; practice?: boolean };
}): Item<"session"> {
  const { active, finish } = input;
  const topicIds = [...new Set(active.topicIds ?? (active.topic ? [active.topic] : []))];
  const academicMetadata = active.track === "al-2028";
  return {
    id: active.id,
    created: new Date(active.started).toISOString(),
    kind: "session",
    track: active.track,
    subject: active.subject,
    topic: academicMetadata
      ? topicIds.length === 1 ? topicIds[0] : undefined
      : active.topic,
    topicIds: academicMetadata && topicIds.length ? topicIds : undefined,
    activityType: academicMetadata ? active.activityType : undefined,
    task: active.task,
    block: active.block,
    planId: active.planId,
    recordingId: academicMetadata ? active.recordingId : undefined,
    paperPracticeId: academicMetadata ? active.paperPracticeId : undefined,
    paperStage: academicMetadata ? active.paperStage : undefined,
    purpose: active.track === "ai-olympiads" ? undefined : finish.practice ? "Practicing" : active.purpose,
    started: new Date(active.started).toISOString(),
    ended: finish.ended,
    seconds: finish.seconds,
    paused: finish.paused,
    mode: active.mode === "Pomodoro" ? "Countdown" : active.mode,
    targetSeconds: active.mode === "Target" ? active.targetSeconds : undefined,
    examDeadline: active.mode === "Exam" ? active.examDeadline : undefined,
    notes: [active.goal, finish.notes].filter(Boolean).join("\n") || undefined,
  };
}

export function completionHandoff(session: Item<"session">): ActivityCompletionHandoff {
  return { session };
}

/** Resolves only after the measured record has committed, for Agent E's optional outcome flow. */
export async function saveMeasuredSessionAndHandoff(
  saveMeasuredSession: (session: Item<"session">) => Promise<void>,
  session: Item<"session">,
): Promise<ActivityCompletionHandoff> {
  await saveMeasuredSession(session);
  return completionHandoff(session);
}
