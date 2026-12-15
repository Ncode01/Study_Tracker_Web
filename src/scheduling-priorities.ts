import type { Item } from "./domain";
import type { SchedulingExplanation } from "./rhythm-contracts";

type Task = Item<"task">;

const sourceOrder: Record<string, number> = {
  exam: 0,
  classroom: 1,
  "lesson-catchup": 2,
  "missed-school": 2,
  "missed-tuition": 2,
  "lesson-recording": 3,
  lesson: 3,
  revision: 4,
  weakness: 5,
  mistake: 6,
  "paper-marking": 6,
  "paper-correction": 6,
  continuing: 7,
};

/** Stable, explainable ordering for outstanding work. Lower scores run first. */
export function schedulingPriority(task: Task, date: string, records: Item[]) {
  const backlog = task.backlogSource?.kind;
  const taskTopics = new Set(task.topicIds ?? (task.topic ? [task.topic] : []));
  const exams = records.filter(
    (item): item is Item<"exam"> =>
      item.kind === "exam" &&
      !item.archived &&
      item.scopeStatus === "confirmed" &&
      typeof item.date === "string" &&
      item.date >= date &&
      item.date <= shiftDate(date, 21) &&
      item.topicIds.some((id) => taskTopics.has(id)),
  );
  const examDays = exams.reduce(
    (min, exam) => Math.min(min, daysBetween(date, exam.date!)),
    Infinity,
  );
  const sourceScore = sourceOrder[backlog ?? ""] ?? 8;
  const priorityScore = task.priority === "High" ? -2 : task.priority === "Low" ? 2 : 0;
  const score = (Number.isFinite(examDays) ? examDays * 0.25 : 100) + sourceScore + priorityScore;
  const explanation: SchedulingExplanation = Number.isFinite(examDays)
    ? { code: "confirmed-exam", message: `Confirmed exam scope is ${examDays} day${examDays === 1 ? "" : "s"} away.`, recordIds: exams.map((exam) => exam.id) }
    : backlog
      ? { code: backlog, message: sourceMessage(backlog), recordIds: [task.id, task.backlogSource!.sourceId] }
      : { code: "task-priority", message: `${task.priority} priority; retaining the recorded playlist order for ties.`, recordIds: [task.id] };
  return { score, explanation };
}

function sourceMessage(source: string) {
  const labels: Record<string, string> = {
    exam: "Exam scope needs study.", classroom: "Immediate classroom readiness.",
    "lesson-catchup": "Unresolved missed lesson.", "missed-school": "Unresolved missed school lesson.",
    "missed-tuition": "Unresolved missed class lesson.", "lesson-recording": "Recorded lesson work remains.",
    lesson: "Lesson coverage work remains.", revision: "Revision is due.", weakness: "Demonstrated weakness needs practice.",
    mistake: "Paper correction or retest work remains.", "paper-marking": "Paper marking remains.",
    "paper-correction": "Paper correction remains.", continuing: "Continue incomplete work.",
  };
  return labels[source] ?? "Outstanding study work.";
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
