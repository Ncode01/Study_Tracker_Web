import { useMemo, useState } from "react";
import { itemsOf, ACTIVITY_TYPE_LABELS, type Item } from "./domain";
import { buildBacklog, type BacklogItem, type BacklogReason } from "./backlog";
import { useWorkspace } from "./workspace";
import { palette } from "./pilot";
import { subjectGroup } from "./notebook-data";
import { getActivityTopicIds } from "./activity";

const reasonLabels: Record<BacklogReason, string> = {
  "missed-lesson": "Missed lesson",
  "revision-due": "Due revision",
  "classroom-readiness": "Classroom readiness",
  "exam-readiness": "Exam readiness",
  "weak-topic": "Needs practice",
  "mistake-practice": "Unresolved mistake",
  "continuing-study": "Continue studying",
  "unscheduled-study": "Unscheduled study",
};

export function BacklogView({
  today,
  onPlan,
  onOpenTask,
}: {
  today: string;
  onPlan: (item: BacklogItem, topicId: string | undefined, date: string) => void;
  onOpenTask: (task: Item<"task">) => void;
}) {
  const { items, topics } = useWorkspace();
  const backlog = useMemo(() => buildBacklog(items, today), [items, today]);
  const subjects = itemsOf(items, "subject");
  const labels = new Map(subjects.map((subject) => [subject.id, subject.title]));
  const [subject, setSubject] = useState("all");
  const [reason, setReason] = useState("all");
  const [planDate, setPlanDate] = useState(today);
  const [topicChoice, setTopicChoice] = useState<Record<string, string>>({});
  const visible = backlog.filter((entry) =>
    (subject === "all" || entry.subject === subject) &&
    (reason === "all" || entry.reason === reason),
  );
  const hasAcademicWork = items.some((item) =>
    ["topic", "lesson", "exam", "task", "session", "mistake"].includes(item.kind),
  );
  const taskById = new Map(itemsOf(items, "task").map((task) => [task.id, task]));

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
      ) : !visible.length ? (
        <p className="backlog-empty">No activities match these filters.</p>
      ) : (
        <ol className="backlog-list">
          {visible.map((entry) => {
            const firstTopic = entry.topicIds[0];
            const subjectName = entry.subject ? labels.get(entry.subject) ?? "Subject unavailable" : "General study";
            const grouped = entry.reason === "missed-lesson" && entry.topicIds.length > 1;
            const planned = entry.matchingOpenTaskIds.map((id) => taskById.get(id)).filter((task): task is Item<"task"> => Boolean(task));
            const plannedTopicIds = new Set(planned.flatMap(getActivityTopicIds));
            const remainingTopicIds = entry.topicIds.filter((id) => !plannedTopicIds.has(id));
            const fullyPlanned = planned.length > 0 && (!entry.topicIds.length || !remainingTopicIds.length);
            return (
              <li className="backlog-row" key={entry.id} style={entry.subject ? { borderInlineStart: `3px solid ${palette[subjectGroup(entry.subject)]}`, paddingInlineStart: 12 } : undefined}>
                <div className="backlog-row-title">
                  <span className="backlog-tier" aria-label={`Priority ${entry.priorityTier + 1}`}>{entry.priorityTier + 1}</span>
                  <div>
                    <h3>{entry.title}</h3>
                    <div className="backlog-tags">
                      <span>{subjectName}</span>
                      <span>{ACTIVITY_TYPE_LABELS[entry.activityType]}</span>
                      <span>{reasonLabels[entry.reason]}</span>
                    </div>
                  </div>
                </div>
                <p>{entry.explanation}</p>
                {entry.topicIds.length > 0 && (
                  <p className="backlog-topics">{entry.topicIds.map((id) => topics.byId.get(id)?.title ?? id).join(" · ")}</p>
                )}
                <div className="sf-row backlog-meta">
                  <span>{entry.estimatedMinutes ? `${entry.estimatedMinutes} min estimate` : ""}</span>
                  {entry.dueDate && <time dateTime={entry.dueDate}>{entry.dueDate}</time>}
                </div>
                {planned.length > 0 && (
                  <div className="backlog-planned">
                    <span role="status">{fullyPlanned ? "Planned" : "Partly planned"}</span>
                    {planned.map((task) => <button className="secondary" key={task.id} onClick={() => onOpenTask(task)}>Open {task.title}</button>)}
                  </div>
                )}
                {!fullyPlanned && (
                  <div className="backlog-plan-actions">
                    {grouped && remainingTopicIds.length > 0 && (
                      <label>
                        Topic to plan
                        <select aria-label={`Choose a topic to plan from ${entry.title}`} value={remainingTopicIds.includes(topicChoice[entry.id]) ? topicChoice[entry.id] : remainingTopicIds[0]} onChange={(event) => setTopicChoice((previous) => ({ ...previous, [entry.id]: event.target.value }))}>
                          {remainingTopicIds.map((id) => <option key={id} value={id}>{topics.byId.get(id)?.title ?? id}</option>)}
                        </select>
                      </label>
                    )}
                    <button className="primary" onClick={() => onPlan(entry, grouped ? (remainingTopicIds.includes(topicChoice[entry.id]) ? topicChoice[entry.id] : remainingTopicIds[0]) : firstTopic, planDate)}>Plan activity</button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
