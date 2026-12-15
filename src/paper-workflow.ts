import { itemsOf, makeBase, type Item } from "./domain";
import type { ActivityLaunchContext } from "./rhythm-contracts";

export type PaperState = "Planned" | "Attempt in progress" | "Attempted, awaiting marking" | "Marked" | "Corrections outstanding" | "Retest outstanding" | "Complete";
export type PaperLifecycle = { paper: Item<"paperPractice">; state: PaperState; assessment?: Item<"assessment">; mistakes: Item<"mistake">[]; retests: Item<"retest">[] };

export function paperState(items: Item[], paper: Item<"paperPractice">): PaperLifecycle {
  const assessment = paper.assessmentId ? items.find((x): x is Item<"assessment"> => x.kind === "assessment" && x.id === paper.assessmentId) : undefined;
  const mistakes = itemsOf(items, "mistake").filter((m) => m.assessment === assessment?.id);
  const retests = itemsOf(items, "retest").filter((r) => mistakes.some((m) => m.id === r.mistake));
  const outstanding = mistakes.filter((m) => !retests.some((r) => r.mistake === m.id && r.outcome === "Solved independently"));
  const active = itemsOf(items, "task").some((t) => t.paperPracticeId === paper.id && t.paperStage === "attempt" && !t.completed);
  const state: PaperState = active ? "Attempt in progress" : !paper.attemptedAt ? "Planned" : !assessment ? "Attempted, awaiting marking" : outstanding.some((m) => !retests.some((r) => r.mistake === m.id)) ? "Corrections outstanding" : outstanding.length ? "Retest outstanding" : "Complete";
  return { paper, state, assessment, mistakes, retests };
}

export function paperLaunchContext(paper: Item<"paperPractice">, stage: "attempt" | "marking" | "correction"): ActivityLaunchContext {
  return { track: paper.track, subject: paper.subject, topicIds: paper.topicIds, activityType: "paper-practice", purpose: stage === "attempt" ? "Learning" : "Practicing", paperPracticeId: paper.id, paperStage: stage };
}

/** Stable Planner/Backlog provenance for obligations owned by a paper lifecycle. */
export function paperObligations(items: Item[], paper: Item<"paperPractice">) {
  const lifecycle = paperState(items, paper);
  const rows: Array<{ id: string; title: string; subject: string; topicIds: string[]; activityType: "paper-practice"; paperPracticeId: string; paperStage: "marking" | "correction"; backlogSource: { kind: "paper-marking" | "paper-correction"; sourceId: string } }> = [];
  if (paper.attemptedAt && !lifecycle.assessment) rows.push({ id: stablePaperId(paper.id, "marking"), title: `Mark ${paper.title}`, subject: paper.subject, topicIds: paper.topicIds ?? [], activityType: "paper-practice", paperPracticeId: paper.id, paperStage: "marking", backlogSource: { kind: "paper-marking", sourceId: paper.id } });
  if (lifecycle.assessment && lifecycle.state !== "Complete" && lifecycle.mistakes.length === 0) rows.push({ id: stablePaperId(paper.id, "correction"), title: `Review ${paper.title} corrections`, subject: paper.subject, topicIds: paper.topicIds ?? [], activityType: "paper-practice", paperPracticeId: paper.id, paperStage: "correction", backlogSource: { kind: "paper-correction", sourceId: paper.id } });
  return rows;
}

/** Save the paper and its assessment together. Existing assessment links are immutable here. */
export async function markPaper(input: { items: Item[]; paper: Item<"paperPractice">; score: number; maximum: number; date: string; source?: string; year?: number; term?: string; paperType?: string; minutes?: number; correct?: number; incorrect?: number; unanswered?: number; notes?: string; commit: (changes: Item[], baselines: Item[]) => Promise<void> }) {
  const { items, paper, commit } = input;
  if (!Number.isFinite(input.score) || !Number.isFinite(input.maximum) || input.maximum <= 0 || input.score < 0 || input.score > input.maximum) throw new Error("Marks must be between zero and a positive maximum.");
  const linked = paper.assessmentId ? items.find((x): x is Item<"assessment"> => x.kind === "assessment" && x.id === paper.assessmentId) : undefined;
  if (paper.assessmentId && !linked) throw new Error("The linked assessment is missing. Refresh before marking.");
  const assessment: Item<"assessment"> = linked ? { ...linked, date: input.date, score: input.score, maximum: input.maximum, source: input.source, year: input.year, term: input.term as Item<"assessment">["term"], paper: input.paperType as Item<"assessment">["paper"], minutes: input.minutes, correct: input.correct, incorrect: input.incorrect, unanswered: input.unanswered, notes: input.notes } : {
    ...makeBase(), id: stablePaperId(paper.id,"assessment"), kind: "assessment", track: paper.track, title: [paper.title, input.date].filter(Boolean).join(" · ").slice(0, 200), subject: paper.subject, topicIds: paper.topicIds, date: input.date, score: input.score, maximum: input.maximum, source: input.source ?? paper.source, year: input.year ?? paper.year, term: (input.term ?? paper.term) as Item<"assessment">["term"], paper: (input.paperType ?? paper.paper) as Item<"assessment">["paper"], minutes: input.minutes, correct: input.correct, incorrect: input.incorrect, unanswered: input.unanswered, notes: input.notes,
  };
  const updatedPaper: Item<"paperPractice"> = { ...paper, assessmentId: assessment.id };
  await commit([assessment, updatedPaper], [ ...(linked ? [linked] : []), paper ]);
  return { paper: updatedPaper, assessment };
}

export function startPaperAttempt(paper: Item<"paperPractice">, now = new Date().toISOString()) {
  return { ...paper, attemptedAt: paper.attemptedAt ?? now };
}

function stableHash(value: string) {
  let a = 2166136261, b = 2246822519;
  for (let i = 0; i < value.length; i++) { const code=value.charCodeAt(i); a=Math.imul(a^code,16777619); b=Math.imul(b^code,3266489917); }
  return `${(a>>>0).toString(36)}${(b>>>0).toString(36)}`;
}
export function stablePaperId(paperId: string, kind: "assessment" | "marking" | "correction" | "mistake" | "retest", sourceId = "") { return `paper-${kind}-${stableHash(`${paperId}|${sourceId}`)}`; }
