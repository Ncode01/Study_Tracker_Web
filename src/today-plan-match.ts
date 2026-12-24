import { itemsOf, revisionCycleOf, type Item } from "./domain";
import { taskCompleted } from "./planning";

type Plan = Item<"task" | "block">;
type Purpose = NonNullable<Item<"session">["purpose"]>;

/** A plan may support a recommendation only when its persisted identity agrees exactly. */
export function planMatchesRecommendation(
  item: Plan,
  items: Item[],
  topic: Item<"topic">,
  purpose: Purpose,
): boolean {
  if (item.track !== topic.track) return false;
  if (item.kind === "block" && item.category && item.category !== "study") return false;

  const task = item.kind === "task"
    ? item
    : item.task
      ? itemsOf(items, "task").find((candidate) => candidate.id === item.task)
      : undefined;
  if (item.kind === "block" && item.task && !task) return false;
  if (task && (task.track !== item.track || taskCompleted(task, items))) return false;
  if (item.kind === "block" && task && (
    (item.subject !== undefined && task.subject !== undefined && item.subject !== task.subject) ||
    (item.topic !== undefined && task.topic !== undefined && item.topic !== task.topic)
  )) return false;

  const subject = item.subject ?? task?.subject;
  const selectedTopic = item.topic ?? task?.topic;
  const selectedPurpose = task?.purpose ?? "Learning";
  if (subject !== topic.subject || selectedTopic !== topic.id || selectedPurpose !== purpose)
    return false;
  if (task?.work || task?.assessment || task?.retestOf) return false;

  if (purpose === "Revising") {
    return Boolean(
      task &&
      !topic.archived &&
      topic.schedule &&
      task.revisionCycle === revisionCycleOf(topic),
    );
  }
  return (purpose === "Learning" || purpose === "Practicing") &&
    task?.revisionCycle === undefined;
}
