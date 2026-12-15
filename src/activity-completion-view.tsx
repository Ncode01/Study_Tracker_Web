import { useState } from "react";
import { dayKey } from "./calculations";
import { itemsOf, makeBase, type Item, LEARNING } from "./domain";
import { completePaperAttempt } from "./paper-workflow";
import { PaperMarking } from "./paper-marking";
import { PaperCorrections } from "./paper-corrections";
import { useWorkspace } from "./workspace";
import {
  advanceRevisionBatch, clearRevisionBatch, createRevisionBatch, markRevisionBatchEntry,
  pauseRevisionBatch, readRevisionBatch, setRevisionBatchOutcome, writeRevisionBatch,
  type RevisionBatch, type RevisionBatchOutcome,
} from "./revision-batch";
import { readActivityCompletionDraft, writeActivityCompletionDraft } from "./activity-completion";

function stableId(sessionId: string, source: string) {
  let hash = 2166136261;
  for (const char of `${sessionId}|${source}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `activity-${(hash >>> 0).toString(36)}`;
}

export function ActivityCompletion({ session, onDone }: { session: Item<"session">; onDone: () => void }) {
  const workspace = useWorkspace();
  const { items, topics } = workspace;
  const accountId = workspace.user.uid;
  const draft = readActivityCompletionDraft(accountId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [batch, setBatch] = useState<RevisionBatch | null>(() => readRevisionBatch(accountId));
  const [positions, setPositions] = useState<Record<string, string>>(draft?.playbackPositions ?? {});
  const [learning, setLearning] = useState<Record<string, string>>(draft?.outcomeDrafts ?? {});
  const [savedReviewIds, setSavedReviewIds] = useState<string[]>(draft?.savedOutcomeTopicIds ?? []);
  const [reviewChoices, setReviewChoices] = useState<Record<string, string>>(draft?.outcomeDrafts ?? {});
  const [mistakeText, setMistakeText] = useState(draft?.mistakeDraft?.text ?? "");
  const [mistakeTopic, setMistakeTopic] = useState(draft?.mistakeDraft?.topicId ?? "");
  const [mistakeCategory, setMistakeCategory] = useState<Item<"mistake">["category"]>((draft?.mistakeDraft?.category as Item<"mistake">["category"]) ?? "Conceptual");
  const [markingOpen, setMarkingOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const topicIds = [...new Set(session.topicIds ?? (session.topic ? [session.topic] : []))];
  const revisionTopics = topicIds.map((id) => topics.byId.get(id)).filter((topic): topic is Item<"topic"> => !!topic);
  const selectedTopics = topicIds.map((id) => topics.byId.get(id)).filter((topic): topic is Item<"topic"> => !!topic && !topic.archived && topics.leafIds.has(topic.id));
  const task = itemsOf(items, "task").find((item) => item.id === (session.planId ?? session.task));
  const paper = itemsOf(items, "paperPractice").find((item) => item.id === session.paperPracticeId);
  const recording = itemsOf(items, "recording").find((item) => item.id === session.recordingId);
  const lesson = recording && itemsOf(items, "lesson").find((item) => item.id === recording.lessonId);
  const completionDate = dayKey();
  const sessionReviewDate = dayKey(new Date(session.ended));
  const expectedSequence = (topicId: string) => draft?.expectedSequenceByTopic?.[topicId];
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  async function recordReview(topicId: string, outcome: RevisionBatchOutcome, eventId: string, expected: number) {
    const existing = workspace.allRecords.find((item) => item.id === eventId);
    if (existing) {
      if (existing.kind !== "topicReview" || existing.topic !== topicId || existing.sessionId !== session.id || existing.outcome !== outcome || existing.date !== sessionReviewDate || existing.subject !== session.subject || existing.track !== session.track)
        throw new Error("This review ID already has different academic evidence. No history was changed.");
      return;
    }
    const topic = topics.byId.get(topicId);
    if (!topic || topic.archived || !topics.leafIds.has(topicId)) throw new Error("This topic is no longer active. Refresh the revision list.");
    await workspace.submitTopicReview({ topicId, eventId, expected, outcome, date: sessionReviewDate, intervals: draft?.intervals ?? workspace.prefs.intervals, sessionId: session.id });
  }
  function setBatchState(next: RevisionBatch) { writeRevisionBatch(next); setBatch(next); }
  function persistDraft(patch: Partial<NonNullable<typeof draft>>) {
    const current = readActivityCompletionDraft(accountId);
    if (current) writeActivityCompletionDraft({ ...current, ...patch, updatedAt: new Date().toISOString() });
  }
  const activeBatch = batch?.session?.id === session.id ? batch : null;
  const batchEntry = activeBatch?.entries[activeBatch.current];
  const eligibleTopics = selectedTopics.filter((topic) => expectedSequence(topic.id) !== undefined && (topic.revisionSeq ?? 0) === expectedSequence(topic.id) && !!topic.schedule && completionDate > (topic.schedule.lastReviewed ?? topic.schedule.enrolled));
  const todayEligible = (topic: Item<"topic">) => !!topic.schedule && completionDate > (topic.schedule.lastReviewed ?? topic.schedule.enrolled);
  const commitCatchup = (topicId: string) => run(async () => {
    if (!lesson) throw new Error("The linked lesson is unavailable.");
    if (!lesson.topicIds.includes(topicId)) throw new Error("The selected topic is not covered by this lesson.");
    await workspace.markCatchUp([lesson.id], topicId, true);
  });

  return <section className="sf-form activityCompletion" aria-label="Activity completion">
    <h3>Session saved · optional outcomes</h3>
    <p>{session.seconds} seconds of measured study time are saved. Choose any outcomes to record; leaving them unchanged is allowed.</p>
    {session.purpose === "Revising" && topicIds.length > 1 && (
      <section className="sf-stack">
        <h4>Revision batch</h4>
        {!activeBatch ? <button className="secondary" disabled={!eligibleTopics.length || busy} onClick={() => {
          const next = createRevisionBatch(accountId, session, eligibleTopics.map((topic) => ({ id: topic.id, revisionSeq: draft?.expectedSequenceByTopic?.[topic.id] ?? topic.revisionSeq ?? 0 })));
          setBatchState(next);
        }}>Start batch ({eligibleTopics.length} eligible)</button> : <>
          <p>{activeBatch.entries.filter((entry) => entry.status === "saved").length} of {activeBatch.entries.length} saved · {activeBatch.paused ? "Paused" : `Topic ${Math.min(activeBatch.current + 1, activeBatch.entries.length)} of ${activeBatch.entries.length}`}</p>
          <div className="actions">
            <button className="secondary" disabled={busy} onClick={() => setBatchState(pauseRevisionBatch(activeBatch, !activeBatch.paused))}>{activeBatch.paused ? "Resume" : "Pause"}</button>
            <button className="secondary" onClick={() => { clearRevisionBatch(accountId); setBatch(null); }}>End batch</button>
          </div>
          {batchEntry && !activeBatch.paused && <>
            <strong>{topics.byId.get(batchEntry.topicId)?.title ?? "Topic unavailable"}</strong>
            <div className="actions">{(["Forgot", "Struggled", "Confident"] as const).map((outcome) => <button key={outcome} className="secondary" disabled={busy || (!!batchEntry.outcome && batchEntry.outcome !== outcome)} onClick={() => {
              const chosen = setRevisionBatchOutcome(activeBatch, batchEntry.topicId, outcome); setBatchState(chosen);
              void run(async () => {
                const entry = chosen.entries[chosen.current];
                await recordReview(entry.topicId, outcome, entry.eventId, entry.expected);
                const saved = markRevisionBatchEntry(chosen, entry.topicId, "saved");
                setBatchState(advanceRevisionBatch(saved));
              });
            }}>{outcome}</button>)}</div>
            <button className="secondary" disabled={busy} onClick={() => setBatchState(advanceRevisionBatch(markRevisionBatchEntry(activeBatch, batchEntry.topicId, "skipped")))}>Skip topic</button>
            {batchEntry.outcome && <button className="secondary" disabled={busy} onClick={() => void run(async () => {
              await recordReview(batchEntry.topicId, batchEntry.outcome!, batchEntry.eventId, batchEntry.expected);
              setBatchState(advanceRevisionBatch(markRevisionBatchEntry(activeBatch, batchEntry.topicId, "saved")));
            })}>Retry saved outcome</button>}
          </>}
        </>}
      </section>
    )}
    {session.purpose === "Revising" && topicIds.length === 1 && revisionTopics.length === 1 && <section className="sf-stack"><h4>Revision outcome · {revisionTopics[0].title}</h4>{(() => { const topic = revisionTopics[0]; const eventId = stableId(session.id, topic.id); const existing = workspace.allRecords.find((item) => item.id === eventId); if (existing) return existing.kind === "topicReview" && existing.topic === topic.id && existing.sessionId === session.id && existing.outcome !== "Learned" && existing.date === sessionReviewDate && existing.subject === session.subject && existing.track === session.track ? <p>Outcome saved · {existing.outcome}.</p> : <p role="alert">This review ID contains conflicting evidence. No history was changed.</p>; if (savedReviewIds.includes(topic.id)) return <p>Outcome saved.</p>; if (topic.archived || !topics.leafIds.has(topic.id)) return <p role="status">This topic is archived or unavailable. Its review was left unchanged.</p>; if (expectedSequence(topic.id) === undefined) return <p role="status">The saved revision baseline is unavailable. Leave this outcome outstanding rather than overwrite a newer schedule.</p>; return (["Forgot", "Struggled", "Confident"] as const).map((outcome) => <button key={outcome} className="secondary" disabled={busy || (!todayEligible(topic) && reviewChoices[topic.id] !== outcome) || (!!reviewChoices[topic.id] && reviewChoices[topic.id] !== outcome)} onClick={() => { const choices = { ...reviewChoices, [topic.id]: outcome }; setReviewChoices(choices); persistDraft({ outcomeDrafts: choices }); void run(async () => { await recordReview(topic.id, outcome, eventId, expectedSequence(topic.id)!); const next = [...new Set([...savedReviewIds, topic.id])]; setSavedReviewIds(next); persistDraft({ savedOutcomeTopicIds: next }); }); }}>{reviewChoices[topic.id] === outcome ? `Retry ${outcome}` : outcome}</button>); })()}</section>}
    {session.activityType === "self-study" && selectedTopics.length > 0 && <section className="sf-stack"><h4>Learning outcomes by topic</h4>{selectedTopics.map((topic) => <div className="sf-stack" key={topic.id}><label>{topic.title}<select value={learning[topic.id] ?? ""} disabled={busy} onChange={(event) => { const next = { ...learning, [topic.id]: event.target.value }; setLearning(next); persistDraft({ outcomeDrafts: next }); }}><option value="">Leave unchanged</option>{LEARNING.map((value) => <option key={value}>{value}</option>)}</select></label><button type="button" className="secondary" disabled={busy || !learning[topic.id]} onClick={() => void run(async () => { await workspace.saveTopicLearning(topic, learning[topic.id] as NonNullable<Item<"topic">["learning"]>); const next = { ...learning, [topic.id]: "" }; setLearning(next); persistDraft({ outcomeDrafts: next }); })}>Save topic outcome</button></div>)}</section>}
    {recording && <section className="sf-stack"><h4>Recording progress · {recording.title}</h4><label>Playback position in seconds<input type="number" min={0} max={recording.durationSeconds} value={positions[recording.id] ?? String(recording.watchedSeconds)} onChange={(event) => { const next = { ...positions, [recording.id]: event.target.value }; setPositions(next); persistDraft({ playbackPositions: next }); }} /></label><button className="secondary" disabled={busy} onClick={() => void run(async () => {
      const latest = itemsOf(workspace.allRecords, "recording").find((item) => item.id === recording.id);
      if (!latest || latest.durationSeconds !== recording.durationSeconds) throw new Error("Recording changed. Refresh before saving progress.");
      const supplied = Number(positions[recording.id] ?? recording.watchedSeconds);
      if (!Number.isInteger(supplied) || supplied < 0 || supplied > latest.durationSeconds) throw new Error("Playback position must be within the recording bounds.");
      await workspace.commitAcademicChanges([{ ...latest, watchedSeconds: Math.max(latest.watchedSeconds, supplied) }], [latest]);
    })}>Save playback progress</button>
      {lesson && <fieldset><legend>Confirm lesson catch-up (optional)</legend>{lesson.topicIds.map((topicId) => <label className="sf-inline" key={topicId}><input type="checkbox" disabled={busy || lesson.caughtUpTopicIds.includes(topicId)} onChange={() => commitCatchup(topicId)} />{topics.byId.get(topicId)?.title ?? topicId}{lesson.caughtUpTopicIds.includes(topicId) ? " · caught up" : ""}</label>)}</fieldset>}
    </section>}
    {session.activityType === "question-practice" && <section className="sf-stack"><h4>Significant mistake (optional)</h4><label>What went wrong?<textarea maxLength={20000} value={mistakeText} onChange={(event) => { setMistakeText(event.target.value); persistDraft({ mistakeDraft: { text: event.target.value, topicId: mistakeTopic, category: mistakeCategory } }); }} /></label><label>Related topic<select value={mistakeTopic} onChange={(event) => { setMistakeTopic(event.target.value); persistDraft({ mistakeDraft: { text: mistakeText, topicId: event.target.value, category: mistakeCategory } }); }}><option value="">No topic</option>{selectedTopics.map((topic) => <option value={topic.id} key={topic.id}>{topic.title}</option>)}</select></label><label>Category<select value={mistakeCategory} onChange={(event) => { const value = event.target.value as Item<"mistake">["category"]; setMistakeCategory(value); persistDraft({ mistakeDraft: { text: mistakeText, topicId: mistakeTopic, category: value } }); }}>{["Conceptual", "Calculation", "Careless", "Wrong method", "Time management", "Incomplete solution", "Forgotten theory", "Programming logic", "Syntax", "Other"].map((value) => <option key={value}>{value}</option>)}</select></label><button className="secondary" disabled={busy || !mistakeText.trim()} onClick={() => void run(async () => {
      const topic = mistakeTopic ? topics.byId.get(mistakeTopic) : undefined;
      if (mistakeTopic && (!topic || topic.subject !== session.subject || !topics.leafIds.has(topic.id))) throw new Error("Choose a compatible active topic.");
      const id = stableId(session.id, mistakeText.trim());
      const existing = itemsOf(workspace.allRecords, "mistake").find((item) => item.id === id);
      const base = existing ?? makeBase();
      const mistake = { ...base, id, kind: "mistake" as const, track: session.track, subject: session.subject, topic: topic?.id, title: mistakeText.trim().slice(0, 200), description: mistakeText.trim(), category: mistakeCategory, date: completionDate };
      await workspace.commitAcademicChanges([mistake], existing ? [existing] : []);
      setMistakeText("");
      persistDraft({ mistakeDraft: undefined });
    })}>Save mistake</button></section>}
    {paper && session.paperStage === "attempt" && <button className="secondary" disabled={busy} onClick={() => void run(async () => {
      const latest = itemsOf(workspace.allRecords, "paperPractice").find((item) => item.id === paper.id);
      if (!latest) throw new Error("The paper record is unavailable.");
      await completePaperAttempt({ paper: latest, session, task: task && itemsOf(workspace.allRecords, "task").find((item) => item.id === task.id), commit: workspace.commitAcademicChanges });
    })}>Record paper attempt complete</button>}
    {paper && session.paperStage === "marking" && <button className="secondary" onClick={() => setMarkingOpen(true)}>Open existing paper marking workflow</button>}
    {paper && session.paperStage === "correction" && <button className="secondary" onClick={() => setCorrectionOpen(true)}>Open existing paper correction workflow</button>}
    {task && !task.completed && <button className="secondary" disabled={busy} onClick={() => void run(async () => { const latest = itemsOf(workspace.allRecords, "task").find((item) => item.id === task.id); if (!latest || latest.completed) return; await workspace.save({ ...latest, completed: session.ended }, latest); })}>Mark linked task complete</button>}
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy} onClick={onDone}>Skip remaining optional outcomes</button>
    {paper && markingOpen && <PaperMarking paper={paper} close={() => setMarkingOpen(false)} />}
    {paper && correctionOpen && <PaperCorrections paper={paper} close={() => setCorrectionOpen(false)} />}
  </section>;
}
