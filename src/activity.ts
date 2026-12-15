import type { ActivityType, Item } from "./domain";

type ActivityRecord = Item<"task"> | Item<"session">;

export function getActivityType(item: ActivityRecord): ActivityType {
  if (item.activityType) return item.activityType;
  if (item.purpose === "Revising") return "revision";
  if (item.purpose === "Practicing") return "question-practice";
  return "self-study";
}

export function getActivityTopicIds(item: ActivityRecord): string[] {
  if (item.topicIds) return [...item.topicIds];
  return item.topic ? [item.topic] : [];
}
