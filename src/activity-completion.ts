import type { Item } from "./domain";
import type { ActivityCompletionHandoff } from "./rhythm-contracts";

export type { ActivityCompletionHandoff } from "./rhythm-contracts";
export type ActivityCompletionDraft = {
  accountId: string;
  sessionId: string;
  session: Item<"session">;
  pendingTopicIds: string[];
  saved?: boolean;
  expectedSequenceByTopic?: Record<string, number>;
  outcomeDrafts?: Record<string, string>;
  savedOutcomeTopicIds?: string[];
  playbackPositions?: Record<string, string>;
  mistakeDraft?: { text: string; topicId: string; category: string };
  intervals?: Item<"preferences">["intervals"];
  updatedAt: string;
};

const storageKey = (accountId: string) => `studyforge-completion:${accountId}`;

/** Account-scoped recovery for optional outcomes after the measured record is saved. */
export function readActivityCompletionDraft(accountId: string): ActivityCompletionDraft | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(accountId)) ?? "null") as ActivityCompletionDraft | null;
    return parsed?.accountId === accountId && parsed.session?.kind === "session" ? parsed : null;
  } catch { return null; }
}

export function writeActivityCompletionDraft(draft: ActivityCompletionDraft): void {
  try { localStorage.setItem(storageKey(draft.accountId), JSON.stringify(draft)); } catch { /* The cloud session remains authoritative if local recovery storage is unavailable. */ }
}

export function clearActivityCompletionDraft(accountId: string): void {
  try { localStorage.removeItem(storageKey(accountId)); } catch { /* Best effort cleanup. */ }
}

export function completionHandoff(session: Item<"session">): ActivityCompletionHandoff {
  return { session };
}

export async function saveMeasuredSessionAndHandoff(
  save: (session: Item<"session">) => Promise<void>, session: Item<"session">,
): Promise<ActivityCompletionHandoff> {
  await save(session);
  return completionHandoff(session);
}
