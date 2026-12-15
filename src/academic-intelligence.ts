import type { Item } from "./domain";
import { deriveAcademicAttention as deriveBacklogAttention } from "./backlog";
import type { BacklogItem } from "./backlog";

/** Canonical backlog-backed recommendations, already ordered by evidence priority. */
export function deriveAcademicAttention(records: Item[], date: string): BacklogItem[] {
  return deriveBacklogAttention(records, date);
}
