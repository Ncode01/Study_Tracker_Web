import { itemsOf, makeBase, type Item } from "./domain";
import type { ActivityLaunchContext } from "./rhythm-contracts";

export type PaperState = "Planned" | "Attempt in progress" | "Attempted, awaiting marking" | "Marked" | "Corrections outstanding" | "Retest outstanding" | "Complete";
export type PaperLifecycle = { paper: Item<"paperPractice">; state: PaperState; assessment?: Item<"assessment">; mistakes: Item<"mistake">[]; retests: Item<"retest">[] };

export function paperState(items: Item[], paper: Item<"paperPractice">, activeSession?: Pick<Item<"session">, "track" | "subject" | "activityType" | "paperPracticeId" | "paperStage">): PaperLifecycle {
  const assessment = paper.assessmentId ? items.find((x): x is Item<"assessment"> => x.kind === "assessment" && x.id === paper.assessmentId && x.track === paper.track && x.subject === paper.subject) : undefined;
  // An unmarked paper has no assessment identity to own mistake evidence.
  const mistakes = assessment ? itemsOf(items, "mistake").filter((m) => m.assessment === assessment.id) : [];
  const mistakeIds = new Set(mistakes.map((m) => m.id));
  const retests = itemsOf(items, "retest").filter((r) => mistakeIds.has(r.mistake));
  const latestByMistake = new Map<string, Item<"retest">>();
  for (const retest of retests.sort((a, b) => a.date.localeCompare(b.date) || a.created.localeCompare(b.created) || a.id.localeCompare(b.id)))
    latestByMistake.set(retest.mistake, retest);
  const outstanding = mistakes.filter((mistake) => latestByMistake.get(mistake.id)?.outcome !== "Solved independently");
  // A planned task is not proof that execution has started. The persisted paper
  // lifecycle currently has no active-session pointer, so only attempt evidence
  // can advance this derived state.
  const active = activeSession?.track === paper.track && activeSession.subject === paper.subject && activeSession.activityType === "paper-practice" && activeSession.paperPracticeId === paper.id && activeSession.paperStage === "attempt";
  const state: PaperState = active ? "Attempt in progress" : !paper.attemptedAt ? "Planned" : !assessment ? "Attempted, awaiting marking" : !paper.correctionsReviewedAt ? "Corrections outstanding" : outstanding.length ? "Retest outstanding" : "Complete";
  return { paper, state, assessment, mistakes, retests };
}

export function paperLaunchContext(paper: Item<"paperPractice">, stage: "attempt" | "marking" | "correction", taskId?: string): ActivityLaunchContext {
  return { track: paper.track, subject: paper.subject, topicIds: paper.topicIds, activityType: "paper-practice", purpose: stage === "attempt" ? "Learning" : "Practicing", paperPracticeId: paper.id, paperStage: stage, taskId };
}

export async function markCorrectionsReviewed(paper: Item<"paperPractice">, commit: (changes: Item[], baselines: Item[]) => Promise<void>, reviewedAt = new Date().toISOString()) {
  if (!paper.assessmentId) throw new Error("Mark the paper before completing correction review.");
  if (paper.correctionsReviewedAt) return paper;
  const updated = { ...paper, correctionsReviewedAt: reviewedAt };
  await commit([updated], [paper]);
  return updated;
}

/** Stable Planner/Backlog provenance for obligations owned by a paper lifecycle. */
export function paperObligations(items: Item[], paper: Item<"paperPractice">) {
  const lifecycle = paperState(items, paper);
  const rows: Array<{ id: string; title: string; subject: string; topicIds: string[]; activityType: "paper-practice"; paperPracticeId: string; paperStage: "marking" | "correction"; backlogSource: { kind: "paper-marking" | "paper-correction"; sourceId: string } }> = [];
  if (paper.attemptedAt && !lifecycle.assessment) rows.push({ id: stablePaperId(paper.id, "marking"), title: `Mark ${paper.title}`, subject: paper.subject, topicIds: paper.topicIds ?? [], activityType: "paper-practice", paperPracticeId: paper.id, paperStage: "marking", backlogSource: { kind: "paper-marking", sourceId: paper.id } });
  if (lifecycle.assessment && !paper.correctionsReviewedAt) rows.push({ id: stablePaperId(paper.id, "correction"), title: `Review ${paper.title} corrections`, subject: paper.subject, topicIds: paper.topicIds ?? [], activityType: "paper-practice", paperPracticeId: paper.id, paperStage: "correction", backlogSource: { kind: "paper-correction", sourceId: paper.id } });
  return rows;
}

/** Save the paper and its assessment together. Existing assessment links are immutable here. */
export async function markPaper(input: { items: Item[]; paper: Item<"paperPractice">; score: number; maximum: number; date: string; source?: string; year?: number; term?: string; paperType?: string; minutes?: number; correct?: number; incorrect?: number; unanswered?: number; notes?: string; commit: (changes: Item[], baselines: Item[]) => Promise<void> }) {
  const { items, paper, commit } = input;
  if (!Number.isFinite(input.score) || !Number.isFinite(input.maximum) || input.maximum <= 0 || input.score < 0 || input.score > input.maximum) throw new Error("Marks must be between zero and a positive maximum.");
  const linked = paper.assessmentId ? items.find((x): x is Item<"assessment"> => x.kind === "assessment" && x.id === paper.assessmentId) : undefined;
  if (paper.assessmentId && !linked) throw new Error("The linked assessment is missing. Refresh before marking.");
  if (linked && (linked.track !== paper.track || linked.subject !== paper.subject)) throw new Error("The linked assessment does not match this paper's track and subject.");
  const assessment: Item<"assessment"> = linked ? { ...linked, date: input.date, score: input.score, maximum: input.maximum, source: input.source, year: input.year, term: input.term as Item<"assessment">["term"], paper: input.paperType as Item<"assessment">["paper"], minutes: input.minutes, correct: input.correct, incorrect: input.incorrect, unanswered: input.unanswered, notes: input.notes } : {
    ...makeBase(), id: stablePaperId(paper.id,"assessment"), kind: "assessment", track: paper.track, title: [paper.title, input.date].filter(Boolean).join(" · ").slice(0, 200), subject: paper.subject, topicIds: paper.topicIds, date: input.date, score: input.score, maximum: input.maximum, source: input.source ?? paper.source, year: input.year ?? paper.year, term: (input.term ?? paper.term) as Item<"assessment">["term"], paper: (input.paperType ?? paper.paper) as Item<"assessment">["paper"], minutes: input.minutes, correct: input.correct, incorrect: input.incorrect, unanswered: input.unanswered, notes: input.notes,
  };
  const updatedPaper: Item<"paperPractice"> = { ...paper, assessmentId: assessment.id };
  await commit([assessment, updatedPaper], [ ...(linked ? [linked] : []), paper ]);
  return { paper: updatedPaper, assessment };
}

export function startPaperAttempt(paper: Item<"paperPractice">): Item<"task"> {
  const base = makeBase();
  return { ...base, kind: "task", track: paper.track, subject: paper.subject, title: `Attempt ${paper.title}`, priority: "Normal", minutes: paper.intendedMinutes, topicIds: paper.topicIds, activityType: "paper-practice", purpose: "Learning", paperPracticeId: paper.id, paperStage: "attempt" };
}

/** Create a distinct authoritative lifecycle for a repeat attempt, retaining only setup metadata. */
export function newPaperAttempt(paper: Item<"paperPractice">): Item<"paperPractice"> {
  const base = makeBase();
  return { ...base, kind: "paperPractice", track: paper.track, subject: paper.subject, title: paper.title, topicIds: paper.topicIds, source: paper.source, year: paper.year, term: paper.term, paper: paper.paper, intendedMinutes: paper.intendedMinutes };
}

/** Called from the saved-session handoff; records the real attempt end time and closes its task atomically. */
export async function completePaperAttempt(input: { paper: Item<"paperPractice">; session: Item<"session">; task?: Item<"task">; commit: (changes: Item[], baselines: Item[]) => Promise<void> }) {
  const { paper, session, task, commit } = input;
  if (session.paperPracticeId !== paper.id || session.paperStage !== "attempt" || session.track !== paper.track || session.subject !== paper.subject) throw new Error("The saved session does not match this paper attempt.");
  const changes: Item[] = [{ ...paper, attemptedAt: paper.attemptedAt ?? session.ended }];
  const baselines: Item[] = [paper];
  if (session.task && task?.id === session.task && task.paperPracticeId === paper.id && !task.completed) {
    changes.push({ ...task, completed: session.ended }); baselines.push(task);
  }
  await commit(changes, baselines);
}

function stableHash(value: string) {
  let a = 2166136261, b = 2246822519;
  for (let i = 0; i < value.length; i++) { const code=value.charCodeAt(i); a=Math.imul(a^code,16777619); b=Math.imul(b^code,3266489917); }
  return `${(a>>>0).toString(36)}${(b>>>0).toString(36)}`;
}
export function stablePaperId(paperId: string, kind: "assessment" | "marking" | "correction" | "mistake" | "retest", sourceId = "") { return `paper-${kind}-${stableHash(`${paperId}|${sourceId}`)}`; }
