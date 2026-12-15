import { backlogSourceSchema, type ActivityType, type BacklogSource, type Item } from "./domain";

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

export function makeBacklogSource(source: BacklogSource): BacklogSource {
  return backlogSourceSchema.parse(source);
}

export function validBacklogSource(value: unknown): value is BacklogSource {
  return backlogSourceSchema.safeParse(value).success;
}

export function sameBacklogSource(a: BacklogSource | undefined, b: BacklogSource | undefined): boolean {
  return Boolean(a && b && a.kind === b.kind && a.sourceId === b.sourceId &&
    a.topicId === b.topicId && a.eventId === b.eventId);
}
