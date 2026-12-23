import { revisionCycleOf, type Item } from "./domain";

type Task = Item<"task">;
type Topic = Item<"topic">;

export type PlannerTaskIdentity = Pick<
  Task,
  "track" | "purpose" | "subject" | "topic" | "work" | "assessment" | "retestOf" | "revisionCycle" | "completed"
>;

/** Returns the identity fields that an ordinary Planner edit must retain. */
export function canonicalPlannerTaskIdentity(task?: Task): PlannerTaskIdentity | undefined {
  if (!task || !(task.work || task.assessment || task.retestOf || task.revisionCycle !== undefined))
    return undefined;
  return {
    track: task.track,
    purpose: task.purpose,
    subject: task.subject,
    topic: task.topic,
    work: task.work,
    assessment: task.assessment,
    retestOf: task.retestOf,
    revisionCycle: task.revisionCycle,
    completed: task.completed,
  };
}

export function plannerIdentityLocked(task?: Task, hasExplicitDraftIdentity = false): boolean {
  return Boolean(canonicalPlannerTaskIdentity(task) || hasExplicitDraftIdentity);
}

/** Resolves a new revision placement only while its explicitly selected cycle is current. */
export function currentPlannerRevisionCycle(topic: Topic | undefined, selected?: number, leaf = true): number {
  if (!topic || topic.archived || !topic.schedule || !leaf)
    throw new Error("This topic is no longer enrolled. Reopen the current revision work and try again.");
  const current = revisionCycleOf(topic);
  if (selected !== undefined && selected !== current)
    throw new Error("The revision cycle changed. Reopen the current revision work and try again.");
  return current;
}

/** Identity guard used by the transaction layer for canonical task edits. */
export function samePlannerTaskIdentity(a: Task, b: Task): boolean {
  const left = canonicalPlannerTaskIdentity(a);
  const right = canonicalPlannerTaskIdentity(b);
  if (!left || !right) return left === right;
  const leftIdentity = { ...left };
  const rightIdentity = { ...right };
  delete leftIdentity.completed;
  delete rightIdentity.completed;
  return JSON.stringify(leftIdentity) === JSON.stringify(rightIdentity);
}
