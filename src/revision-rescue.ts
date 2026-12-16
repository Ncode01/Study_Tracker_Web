import { itemsOf, type Item } from "./domain";
import { dueRevisions, TopicIndex, type Preferences } from "./al";
import { dueRevisionBatch } from "./next-actions";

export type RevisionRescue = ReturnType<typeof deriveRevisionRescue>;
export function deriveRevisionRescue(records: Item[], date: string, preferences: Preferences) {
  const index = new TopicIndex(itemsOf(records.filter((item) => item.track === "al-2028"), "topic"));
  const due = dueRevisions(index, date);
  const plan = dueRevisionBatch(records, date, preferences.reviewBudgetMinutes);
  return {
    overdue: due.filter((topic) => topic.schedule!.due < date),
    dueToday: due.filter((topic) => topic.schedule!.due === date),
    suggested: plan.selected,
    remaining: plan.remaining,
    estimatedMinutes: plan.estimatedMinutes,
  };
}
