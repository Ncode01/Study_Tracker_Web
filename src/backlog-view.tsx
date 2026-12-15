import { useMemo, useState } from "react";
import { itemsOf, ACTIVITY_TYPE_LABELS, type Item } from "./domain";
import { buildBacklog, type BacklogItem, type BacklogReason } from "./backlog";
import { useWorkspace } from "./workspace";
import { palette } from "./pilot";
import { subjectGroup } from "./notebook-data";
import { getActivityTopicIds } from "./activity";
import { RecordingEditor } from "./recording-editor";
import { playbackProgress, remainingStudyMinutes } from "./recordings";

const reasonLabels: Record<BacklogReason, string> = {
  "missed-lesson": "Missed lesson",
  "revision-due": "Due revision",
  "classroom-readiness": "Classroom readiness",
  "exam-readiness": "Exam readiness",
  "weak-topic": "Needs practice",
  "mistake-practice": "Unresolved mistake",
  "continuing-study": "Continue studying",
  "unscheduled-study": "Unscheduled study",
  "paper-marking": "Paper marking",
  "paper-correction": "Paper corrections",
};

export function BacklogView({
  today,
  onPlan,
  onOpenTask,
}: {
  today: string;
  onPlan: (item: BacklogItem, topicIds: string[], date: string) => void;
  onOpenTask: (task: Item<"task">) => void;
}) {
  const { items, topics, sync, syncError, markCatchUp } = useWorkspace();
  const backlog = useMemo(() => buildBacklog(items, today), [items, today]);
  const subjects = itemsOf(items, "subject");
  const labels = new Map(subjects.map((subject) => [subject.id, subject.title]));
  const [subject, setSubject] = useState("all");
  const [reason, setReason] = useState("all");
  const [planDate, setPlanDate] = useState(today);
  const [topicChoice, setTopicChoice] = useState<Record<string, string[]>>({});
  const visible = backlog.filter((entry) =>
    (subject === "all" || entry.subject === subject) &&
    (reason === "all" || entry.reason === reason),
  );
  const hasAcademicWork = items.some((item) =>
    ["topic", "lesson", "exam", "task", "session", "mistake", "paperPractice"].includes(item.kind),
  );
  const taskById = new Map(itemsOf(items, "task").map((task) => [task.id, task]));
  const lessonById = new Map(itemsOf(items, "lesson").map((lesson) => [lesson.id, lesson]));
  const recordingByLesson = new Map(itemsOf(items, "recording").map((recording) => [recording.lessonId, recording]));
  const [recordingLesson, setRecordingLesson] = useState<Item<"lesson">>();
  const [catchupError, setCatchupError] = useState("");
  const workspaceWritable = sync !== "Offline" && sync !== "Cached" && sync !== "Error";
  const stale = sync === "Offline" || sync === "Cached" || sync === "Error";

  return (
    <section className="backlog" aria-labelledby="backlog-heading">
      <div className="sf-row backlog-heading">
        <div>
          <div className="eyebrow">ACADEMIC NOTEBOOK</div>
          <h2 id="backlog-heading">Backlog</h2>
          <p>{backlog.length} outstanding {backlog.length === 1 ? "activity" : "activities"}</p>
        </div>
        <label>
          Plan for
          <input type="date" aria-label="Planning date" value={planDate} onChange={(event) => setPlanDate(event.target.value)} />
        </label>
      </div>
      {stale && <p className="backlog-empty" role="status">{sync === "Error" ? `Could not verify the latest backlog${syncError ? `: ${syncError}` : "."}` : `Showing ${sync === "Cached" ? "cached" : "offline"} records. Connect to verify current backlog items.`} Actions that save changes are unavailable until synchronization is restored.</p>}
      <div className="sf-row backlog-filters">
        <label>
          Subject
          <select aria-label="Filter backlog by subject" value={subject} onChange={(event) => setSubject(event.target.value)}>
            <option value="all">All subjects</option>
            {subjects.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </select>
        </label>
        <label>
          Reason
          <select aria-label="Filter backlog by reason" value={reason} onChange={(event) => setReason(event.target.value)}>
            <option value="all">All reasons</option>
            {Object.entries(reasonLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {!hasAcademicWork ? (
        <p className="backlog-empty">Your study backlog will appear here as you record lessons, topics, exams, and tasks.</p>
      ) : !backlog.length ? (
        <p className="backlog-empty">No outstanding academic activities right now.</p>
      ) : !visible.length ? (
        <p className="backlog-empty">No activities match these filters.</p>
      ) : (
        <div className="backlog-groups">
          {[...new Set(visible.map((entry) => entry.subject ?? "general"))].map((groupId) => {
            const groupEntries = visible.filter((entry) => (entry.subject ?? "general") === groupId);
            const groupTitle = groupId === "general" ? "General study" : labels.get(groupId) ?? "Subject unavailable";
            return <details key={groupId} open>
              <summary>{groupTitle} · {groupEntries.length} obligations</summary>
              <ol className="backlog-list">
          {groupEntries.map((entry) => {
            const firstTopic = entry.topicIds[0];
            const subjectName = entry.subject ? labels.get(entry.subject) ?? "Subject unavailable" : "General study";
            const grouped = entry.reason === "missed-lesson" && entry.topicIds.length > 1;
            const planned = entry.matchingOpenTaskIds.map((id) => taskById.get(id)).filter((task): task is Item<"task"> => Boolean(task));
            const existingTaskCoverage = new Set(planned.flatMap(getActivityTopicIds));
            const datedPlanningCoverage = new Set(planned.filter((task) => task.date).flatMap(getActivityTopicIds));
            const remainingTopicIds = entry.topicIds.filter((id) => !existingTaskCoverage.has(id));
            const remainingDatedTopics = entry.topicIds.filter((id) => !datedPlanningCoverage.has(id));
            const unscheduledTask = entry.reason === "unscheduled-study" ? taskById.get(entry.sourceRefs[0]) : undefined;
            const lesson = entry.reason === "missed-lesson" ? lessonById.get(entry.sourceRefs[0]) : undefined;
            const recording = lesson ? recordingByLesson.get(lesson.id) : undefined;
            const datedPlanned = planned.filter((task) => Boolean(task.date));
            const fullyPlanned = entry.reason === "unscheduled-study" ? false : datedPlanned.length > 0 && (!entry.topicIds.length || !remainingDatedTopics.length);
            const undatedMatch = planned.find((task) => !task.date);
            return (
              <li className="backlog-row" key={entry.id} style={entry.subject ? { borderInlineStart: `3px solid ${palette[subjectGroup(entry.subject)]}`, paddingInlineStart: 12 } : undefined}>
                <details open className="backlog-obligation">
                <summary className="backlog-row-title">
                  <span className="backlog-tier" aria-label={`Priority ${entry.priorityTier + 1}`}>{entry.priorityTier + 1}</span>
                  <div>
                    <h3>{entry.title}</h3>
                    <div className="backlog-tags">
                      <span>{subjectName}</span>
                      <span>{ACTIVITY_TYPE_LABELS[entry.activityType]}</span>
                      <span>{reasonLabels[entry.reason]}</span>
                    </div>
                  </div>
                </summary>
                <p>{entry.explanation}</p>
                {lesson && <div className="backlog-recording">
                  {recording ? <>
                    <progress aria-label={`Recording playback progress for ${recording.title}`} value={playbackProgress(recording)} max={1} />
                    <span>{Math.round(playbackProgress(recording) * 100)}% playback · {remainingStudyMinutes(recording)} min remaining study estimate</span>
                    {recording.url && <a href={recording.url} target="_blank" rel="noopener noreferrer">Open recording</a>}
                  </> : <p>No recording is configured for this missed lesson.</p>}
                  <button className="secondary" disabled={!workspaceWritable} onClick={() => setRecordingLesson(lesson)}>{recording ? "Edit recording details" : "Add recording details"}</button>
                  {recording && recording.watchedSeconds >= recording.durationSeconds && lesson.topicIds.some((id) => !lesson.caughtUpTopicIds.includes(id)) && <div className="actions"><span>Playback complete. Confirm lesson catch-up by topic:</span>{lesson.topicIds.filter((id) => entry.topicIds.includes(id) && !lesson.caughtUpTopicIds.includes(id)).map((id) => <button className="secondary" key={id} disabled={!workspaceWritable} onClick={() => { setCatchupError(""); void markCatchUp([lesson.id], id, true).catch((failure) => setCatchupError(String(failure))); }}>Mark {topics.byId.get(id)?.title ?? id} caught up</button>)}</div>}
                </div>}
                {catchupError && <p role="alert">{catchupError}</p>}
                {entry.topicIds.length > 0 && (
                  <p className="backlog-topics">{entry.topicIds.map((id) => topics.byId.get(id)?.title ?? id).join(" · ")}</p>
                )}
                <div className="sf-row backlog-meta">
                  <span>{entry.estimatedMinutes ? `${entry.estimatedMinutes} min estimate` : ""}</span>
                  {entry.dueDate && <time dateTime={entry.dueDate}>{entry.dueDate}</time>}
                </div>
                <div className="backlog-planned">
                  <span role="status">{entry.reason === "unscheduled-study" ? "Unscheduled" : planned.length === 0 || !datedPlanned.length ? "Needs planning" : fullyPlanned ? "Planned" : "Partly planned"}</span>
                  {entry.reason !== "unscheduled-study" && planned.map((task) => <button className="secondary" key={task.id} onClick={() => onOpenTask(task)}>Open {task.title}</button>)}
                </div>
                {!fullyPlanned && (
                  <div className="backlog-plan-actions">
                    {grouped && remainingTopicIds.length > 0 && (
                      <fieldset className="sf-picker">
                        <legend>Topics for one activity</legend>
                        {remainingTopicIds.map((id) => {
                          const chosen = topicChoice[entry.id] ?? [remainingTopicIds[0]];
                          return <label key={id}>
                            <input type="checkbox" checked={chosen.includes(id)} onChange={(event) => setTopicChoice((previous) => {
                              const current = previous[entry.id] ?? [remainingTopicIds[0]];
                              const next = event.target.checked ? [...current, id] : current.filter((topic) => topic !== id);
                              return { ...previous, [entry.id]: next.length ? next : current };
                            })} />
                            {topics.byId.get(id)?.title ?? id}
                          </label>;
                        })}
                      </fieldset>
                    )}
                    {unscheduledTask || undatedMatch ? <button className="primary" disabled={!workspaceWritable} onClick={() => onOpenTask(unscheduledTask ?? undatedMatch!)}>Schedule activity</button> : <button className="primary" disabled={!workspaceWritable} onClick={() => {
                      const chosen = (topicChoice[entry.id] ?? [remainingTopicIds[0]]).filter((id) => remainingTopicIds.includes(id));
                      onPlan(entry, grouped ? (chosen.length ? chosen : [remainingTopicIds[0]]) : firstTopic ? [firstTopic] : [], planDate);
                    }}>Plan activity</button>}
                  </div>
                )}
                </details>
              </li>
            );
          })}
              </ol>
            </details>;
          })}
        </div>
      )}
      {recordingLesson && <RecordingEditor key={recordingLesson.id} lesson={recordingLesson} recording={recordingByLesson.get(recordingLesson.id)} close={() => setRecordingLesson(undefined)} />}
    </section>
  );
}
