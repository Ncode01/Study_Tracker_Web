import type { Item } from "./domain";

export type RevisionBatchOutcome = "Forgot" | "Struggled" | "Confident";
export type RevisionBatchEntry = { topicId: string; eventId: string; outcome?: RevisionBatchOutcome; status: "pending" | "saved" | "skipped"; expected: number };
export type RevisionBatch = {
  accountId: string;
  sessionId: string;
  session?: Item<"session">;
  current: number;
  paused: boolean;
  entries: RevisionBatchEntry[];
  updatedAt: string;
};

const key = (accountId: string) => `studyforge-revision-batch:${accountId}`;
const eventId = (sessionId: string, topicId: string) => `review-${hash(`${sessionId}|${topicId}`)}`;
function hash(value: string) {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++) result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return (result >>> 0).toString(36);
}

export function createRevisionBatch(accountId: string, session: Item<"session"> | string, topics: Array<{ id: string; revisionSeq?: number }>): RevisionBatch {
  const sessionId = typeof session === "string" ? session : session.id;
  return { accountId, sessionId, ...(typeof session === "string" ? {} : { session }), current: 0, paused: false, updatedAt: new Date().toISOString(), entries: [...new Map(topics.map((topic) => [topic.id, topic])).values()].map((topic) => ({ topicId: topic.id, expected: topic.revisionSeq ?? 0, eventId: eventId(sessionId, topic.id), status: "pending" })) };
}
export function attachRevisionBatchSession(batch: RevisionBatch, session: Item<"session">): RevisionBatch {
  if (batch.sessionId !== session.id) throw new Error("The measured session does not match this revision batch.");
  return { ...batch, session };
}
export function readRevisionBatch(accountId: string): RevisionBatch | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(accountId)) ?? "null") as RevisionBatch | null;
    if (!value || value.accountId !== accountId || !Array.isArray(value.entries)) return null;
    if (!value.sessionId && value.session?.id) value.sessionId = value.session.id;
    return typeof value.sessionId === "string" ? value : null;
  } catch { return null; }
}
export function writeRevisionBatch(batch: RevisionBatch): void { try { localStorage.setItem(key(batch.accountId), JSON.stringify({ ...batch, updatedAt: new Date().toISOString() })); } catch { /* Academic records remain authoritative if local recovery storage is unavailable. */ } }
export function clearRevisionBatch(accountId: string): void { try { localStorage.removeItem(key(accountId)); } catch { /* Best effort cleanup. */ } }
export function advanceRevisionBatch(batch: RevisionBatch): RevisionBatch { return { ...batch, current: Math.min(batch.entries.length, batch.current + 1), updatedAt: new Date().toISOString() }; }
export function setRevisionBatchOutcome(batch: RevisionBatch, topicId: string, outcome: RevisionBatchOutcome): RevisionBatch {
  return { ...batch, entries: batch.entries.map((entry) => entry.topicId === topicId ? { ...entry, outcome, status: "pending" } : entry), updatedAt: new Date().toISOString() };
}
export function markRevisionBatchEntry(batch: RevisionBatch, topicId: string, status: "saved" | "skipped"): RevisionBatch {
  return { ...batch, entries: batch.entries.map((entry) => entry.topicId === topicId ? { ...entry, status } : entry), updatedAt: new Date().toISOString() };
}
export function pauseRevisionBatch(batch: RevisionBatch, paused = true): RevisionBatch { return { ...batch, paused, updatedAt: new Date().toISOString() }; }
