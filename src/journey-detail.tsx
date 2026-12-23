import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { learningOf } from "./al";
import { readyForStudy, type AcademicGraph } from "./academic-graph";
import { itemsOf, makeBase, revisionCycleOf, type Item } from "./domain";
import { CoverageForm } from "./coverage";
import { formatDuration, dayKey, shiftDay } from "./calculations";
import { type JourneyNode } from "./journey-catalog";
import {
  journeyTaskForStart,
  topicDraft,
  type JourneyEvidence,
} from "./journey-evidence";
import { InkSelect, options } from "./ink";
import { profileFor } from "./pilot";
import { useFocusLink, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import { recoveryRemaining } from "./planning";
import { academicWorkLink, pendingAcademicWork } from "./academic-workload";

type Purpose = "Learning" | "Practicing" | "Revising";
const purposes: Purpose[] = ["Learning", "Practicing", "Revising"];
const studyLink = (topic: Item<"topic">) =>
  `/syllabus/${topic.subject}?topic=${encodeURIComponent(topic.id)}`;
const planLink = (task: Item<"task">) =>
  `/planner?task=${encodeURIComponent(task.id)}` +
  (task.date ? "&date=" + task.date : "");

export function JourneyDetail({
  node,
  graph,
  evidence,
  choose,
  expand,
  close,
  edges,
  direction,
}: {
  node: JourneyNode;
  graph: AcademicGraph;
  evidence: JourneyEvidence;
  choose: (id: string) => void;
  expand: (id: string) => void;
  close: () => void;
  edges: {
    direct: boolean;
    helpful: boolean;
    cross: boolean;
    missing: boolean;
  };
  direction: "up" | "down" | "all";
}) {
  const workspace = useWorkspace();
  const today = useToday();
  const focus = useFocusLink();
  const [tab, setTab] = useState<
    "Dependencies" | "Class & history" | "Recovery"
  >("Dependencies");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [coverage, setCoverage] = useState<{ lesson?: Item<"lesson"> }>();
  const [planning, setPlanning] = useState<{
    nodes: string[];
    purpose: Purpose;
  }>();
  const [graphLimit, setGraphLimit] = useState(10);

  const record = evidence.detail(node.id);
  const topic = record?.topic;
  const leaf = !!topic && workspace.topics.leafIds.has(topic.id);
  const subject = workspace.subjects.find((entry) => entry.id === node.subject);
  const children = graph.children.get(node.id) ?? [];
  const concept = node.kind === "concept";
  const readiness = graph.readiness(node.id);
  const stats = evidence.stats.get(node.id);
  const targets = useMemo(
    () =>
      [node, ...graph.under(node.id)]
        .filter(
          (entry) =>
            entry.kind === "concept" || graph.topicByNode.has(entry.id),
        )
        .map((entry) => entry.id),
    [graph, node],
  );
  const recovery = useMemo(() => graph.recovery(targets), [graph, targets]);
  const optional = [
    ...new Set(
      targets.flatMap((id) =>
        graph.readiness(id).helpful.map((path) => path.id),
      ),
    ),
  ].filter((id) => !recovery.includes(id));
  const paths = (way: "up" | "down") => {
    const required = graph.walk(node.id, way, ["required"], edges.direct);
    const seen = new Set(required.map((path) => path.id));
    const supplemental = edges.helpful
      ? graph
          .walk(node.id, way, ["required", "helpful"], edges.direct)
          .filter((path) => !seen.has(path.id))
      : [];
    return [...required, ...supplemental].filter((path) => {
      if (
        !edges.cross &&
        path.edges.some(
          (edge) =>
            graph.nodes.get(edge.prerequisite)?.subject !==
            graph.nodes.get(edge.dependent)?.subject,
        )
      )
        return false;
      if (
        edges.missing &&
        way === "up" &&
        readyForStudy(graph.topicByNode.get(path.id))
      )
        return false;
      return true;
    });
  };
  const related = [
    ...(graph.incoming.get(node.id) ?? []),
    ...(graph.outgoing.get(node.id) ?? []),
  ]
    .filter((edge) => edge.kind === "related")
    .filter(
      (edge) =>
        edges.cross ||
        graph.nodes.get(edge.prerequisite)?.subject ===
          graph.nodes.get(edge.dependent)?.subject,
    );
  const title = (id: string) => graph.nodes.get(id)?.title ?? id;
  const link = (id: string) => (
    <button className="journeyTextButton" onClick={() => choose(id)}>
      {title(id)}
    </button>
  );

  function urgency(id: string, required: boolean) {
    if (!required) return "Helpful";
    const destination = graph.topicByNode.get(id);
    if (!destination) return "Later · curriculum";
    if (
      evidence.upcoming.some(
        (row) =>
          (row.placement?.date ?? row.originalDate) <= shiftDay(today, 7) &&
          row.topicIds?.includes(destination.id),
      )
    )
      return "Immediate · next 7 days";
    if (
      evidence.exams.some(
        (row) =>
          row.scopeStatus === "confirmed" &&
          row.date &&
          row.date >= today &&
          row.date <= shiftDay(today, 30) &&
          row.topicIds.includes(destination.id),
      )
    )
      return "Important · confirmed exam";
    return "Later · curriculum";
  }

  async function track() {
    if (!subject || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const draft = topicDraft(node);
      if (workspace.allRecords.some((entry) => entry.id === draft.id))
        throw Error(
          "This concept has an archived or conflicting topic. Review it in Studies.",
        );
      await workspace.save(draft, null);
      setNotice("Topic added. Study actions become available after sync.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function start(id: string, purpose: Purpose, recoveryLessonId?: string) {
    const tracked = graph.topicByNode.get(id);
    if (!tracked || !workspace.topics.leafIds.has(tracked.id)) {
      choose(id);
      return;
    }
    const task = journeyTaskForStart(
      evidence.tasks.get(tracked.id) ?? [],
      purpose,
      tracked,
    );
    const lesson = recoveryLessonId
      ? itemsOf(workspace.allRecords, "lesson").find(
          (entry) =>
            entry.id === recoveryLessonId &&
            entry.subject === tracked.subject &&
            recoveryRemaining(entry, workspace.allRecords).includes(tracked.id),
        )
      : undefined;
    if (recoveryLessonId && !lesson) {
      setError("This catch-up has already been resolved or is no longer available. Refresh the Journey and choose an open recovery.");
      return;
    }
    const work = lesson ? { kind: "recovery" as const, id: lesson.id } : undefined;
    focus({
      subject: tracked.subject,
      topic: tracked.id,
      purpose,
      task: work ? itemsOf(workspace.allRecords, "task").find(
        (entry) => entry.work?.kind === "recovery" && entry.work.id === work.id,
      )?.id : task?.id,
      planId: work ? itemsOf(workspace.allRecords, "task").find(
        (entry) => entry.work?.kind === "recovery" && entry.work.id === work.id,
      )?.id : task?.id,
      work,
      reviewCycle: purpose === "Revising" ? revisionCycleOf(tracked) : undefined,
    });
  }

  function pathList(way: "up" | "down") {
    const entries = paths(way);
    return (
      <section>
        <h3>{way === "up" ? "Prerequisites" : "Future impact"}</h3>
        {!entries.length && (
          <p>
            {way === "up" && node.foundation
              ? node.foundation
              : way === "up"
                ? "No prerequisite relationships match these filters."
                : "No downstream relationships match these filters."}
          </p>
        )}
        <ul className="journeyList">
          {entries.slice(0, graphLimit).map((path) => {
            const required = path.edges.every(
              (edge) => edge.kind === "required",
            );
            const chain = way === "up" ? [...path.edges].reverse() : path.edges;
            return (
              <li key={path.id}>
                {link(path.id)}
                <small>
                  {way === "up"
                    ? `${required ? "Required" : "Helpful"} · ${graph.topicByNode.has(path.id) ? learningOf(graph.topicByNode.get(path.id)!) : "Unverified"}`
                    : urgency(path.id, required)}
                  {path.edges.length > 1 && " · indirect"}
                </small>
                <details>
                  <summary>Why this connects</summary>
                  <ol>
                    {chain.map((edge) => (
                      <li key={edge.id}>
                        {title(edge.prerequisite)} → {title(edge.dependent)}.{" "}
                        {edge.why}
                        <small>
                          {edge.provenance === "inferred"
                            ? "Inferred from curriculum scope"
                            : "Saved in Studies"}
                          {edge.source && (
                            <>
                              {" "}
                              ·{" "}
                              <a
                                href={edge.source}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Syllabus
                              </a>
                            </>
                          )}
                        </small>
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            );
          })}
        </ul>
        {entries.length > graphLimit && (
          <button
            className="secondary"
            onClick={() => setGraphLimit((limit) => limit + 15)}
          >
            Show more
          </button>
        )}
      </section>
    );
  }

  return (
    <aside className="journeyDetail" aria-label="Selected topic details">
      <header>
        <div>
          <small>
            {graph
              .path(node.id)
              .slice(0, -1)
              .map((entry) => entry.title)
              .join(" / ")}
          </small>
          <h2>{node.title}</h2>
          {node.sinhala && <p lang="si">{node.sinhala}</p>}
        </div>
        <button className="secondary" onClick={close}>
          Close
        </button>
      </header>
      {node.term && <small>{node.term}</small>}
      {graph.ambiguous.has(node.id) && (
        <p role="status">
          More than one workspace topic matches. Open Studies to review the
          existing entries.
        </p>
      )}
      {node.objective && <p>{node.objective}</p>}
      {node.formula && <p className="journeyFormula">{node.formula}</p>}
      {node.practicalCompetency && (
        <p><strong>Practical competency:</strong> {node.practicalCompetency}</p>
      )}
      {node.sourceReference && (
        <small className="muted">Curriculum reference: {node.sourceReference}</small>
      )}
      <p>
        {record
          ? record.learning
          : stats
            ? `${stats.ready} of ${stats.tracked} tracked topics ready`
            : "Personal progress unknown"}
      </p>
      {record && (
        <p>
          School ·{" "}
          {record.observations.some((row) => row.source === "school")
            ? "Coverage recorded"
            : "Unknown"}
          {" · "}Tuition ·{" "}
          {record.coverage.tuition.status === "not-applicable"
            ? "Disabled"
            : record.observations.some((row) => row.source === "tuition")
              ? "Coverage recorded"
              : "Unknown"}
        </p>
      )}
      <div className="journeyActions">
        {children.length > 0 && (
          <button className="secondary" onClick={() => expand(node.id)}>
            Open {node.kind}
          </button>
        )}
        {concept && !topic && !graph.ambiguous.has(node.id) && (
          <button
            className="primary"
            disabled={!subject || busy || !!notice}
            onClick={() => void track()}
          >
            Track in Studies
          </button>
        )}
        {topic && <Link to={studyLink(topic)}>Open in Studies</Link>}
        {leaf && topic && (
          <>
            <button
              className="primary"
              onClick={() =>
                start(
                  node.id,
                  record?.learning === "Practicing" ||
                    record?.learning === "Confident"
                    ? "Practicing"
                    : "Learning",
                )
              }
            >
              Start studying
            </button>
            <button
              className="secondary"
              onClick={() =>
                workspace.edit(
                  "topic",
                  { subject: topic.subject, track: topic.track },
                  topic,
                )
              }
            >
              Edit topic
            </button>
            {topic.schedule &&
              today >
                (topic.schedule.lastReviewed ?? topic.schedule.enrolled) && (
                <button
                  className="secondary"
                  onClick={() => start(node.id, "Revising")}
                >
                  Start review
                </button>
              )}
          </>
        )}
        {(concept || leaf) && !graph.ambiguous.has(node.id) && (
          <button
            className="secondary"
            onClick={() =>
              setPlanning({ nodes: [node.id], purpose: "Learning" })
            }
          >
            Add to plan
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && !topic && <p role="status">{notice}</p>}
      {planning && (
        <JourneyPlan
          key={planning.nodes.join("|") + planning.purpose}
          graph={graph}
          evidence={evidence}
          ids={planning.nodes}
          initial={planning.purpose}
          close={() => setPlanning(undefined)}
        />
      )}
      <nav className="journeyTabs" aria-label="Topic details">
        {(["Dependencies", "Class & history", "Recovery"] as const).map(
          (name) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ),
        )}
      </nav>
      {tab === "Dependencies" && (
        <>
          {children.length > 0 && (
            <ul className="journeyList">
              {children.map((entry) => (
                <li key={entry.id}>{link(entry.id)}</li>
              ))}
            </ul>
          )}
          {(concept || leaf) && (
            <p className="journeyReadiness">
              {readiness.ready.length} ready · {readiness.missing.length}{" "}
              missing · {readiness.unverified.length} unverified ·{" "}
              {readiness.helpful.length} helpful to review
            </p>
          )}
          {concept && node.prerequisiteResearchStatus === "unresolved" && (
            <p className="muted">
              Required-prerequisite research is unresolved. An unrecorded edge does not establish readiness.
              {node.reference && ` Source scope: NIE competency ${node.reference}.`}
            </p>
          )}
          {node.scopeNote && <p className="muted">{node.scopeNote}</p>}
          {concept &&
            !node.foundation &&
            !(graph.incoming.get(node.id) ?? []).some(
              (edge) => edge.kind !== "related",
            ) && <p>Prerequisite research is pending for this concept.</p>}
          {direction !== "down" && pathList("up")}
          {direction !== "up" && pathList("down")}
          {edges.helpful && related.length > 0 && (
            <section>
              <h3>Related concepts</h3>
              <ul className="journeyList">
                {related.map((edge) => (
                  <li key={edge.id}>
                    {link(
                      edge.prerequisite === node.id
                        ? edge.dependent
                        : edge.prerequisite,
                    )}
                    <p>{edge.why}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {tab === "Class & history" && (
        <>
          {leaf && subject && (
            <button className="secondary" onClick={() => setCoverage({})}>
              Record coverage
            </button>
          )}
          {coverage && subject && (
            <CoverageForm
              subject={subject}
              lesson={coverage.lesson}
              initialTopic={topic?.id}
              close={() => setCoverage(undefined)}
            />
          )}
          <h3>Lessons and attendance</h3>
          {!record?.observations.length && (
            <p>No lesson history linked here.</p>
          )}
          <ul className="journeyList">
            {record?.observations.map((row) => (
              <li key={row.id}>
                <span>
                  {evidence.className(row)} · {row.date} · {row.attendance}
                  {row.attendance === "missed" &&
                    !recoveryRemaining(row, workspace.allRecords).includes(record.topic.id) &&
                    " · resolved"}
                </span>
                {row.occurrence && (
                  <Link
                    to={`/planner?date=${row.date}&occurrence=${encodeURIComponent(row.occurrence)}`}
                  >
                    Open class
                  </Link>
                )}
                {leaf && subject && (
                  <button
                    className="journeyTextButton"
                    onClick={() => setCoverage({ lesson: row })}
                  >
                    Edit coverage
                  </button>
                )}
              </li>
            ))}
          </ul>
          <h3>Focus and assessments</h3>
          {!record?.sessions.length && !record?.assessments.length && (
            <p>No linked study or assessment evidence.</p>
          )}
          <ul className="journeyList">
            {record?.sessions.map((row) => (
              <li key={row.id}>
                {dayKey(new Date(row.ended))} · {row.purpose ?? "Study"} ·{" "}
                {formatDuration(row.seconds)}
              </li>
            ))}
            {record?.assessments.map((row) => (
              <li key={row.id}>
                <Link to="/progress?tab=assessments">{row.title}</Link> ·{" "}
                {row.date} · {row.score === undefined || row.maximum === undefined
                  ? "Marks pending"
                  : `${row.score}/${row.maximum}`}
                {row.correction?.completedOn
                  ? " · Corrections complete"
                  : row.correction
                    ? " · Corrections pending"
                    : ""}
              </li>
            ))}
          </ul>
          <h3>Revision</h3>
          {topic?.schedule ? (
            <p>
              Due {topic.schedule.due}
              {topic.schedule.due < today ? " · overdue" : ""}
              {today >
                (topic.schedule.lastReviewed ?? topic.schedule.enrolled) && (
                <button
                  className="journeyTextButton"
                  onClick={() =>
                    setPlanning({ nodes: [node.id], purpose: "Revising" })
                  }
                >
                  Schedule review
                </button>
              )}
            </p>
          ) : (
            <p>No revision enrollment.</p>
          )}
          <ul className="journeyList">
            {record?.reviews.map((row) => (
              <li key={row.id}>
                {row.date} · {row.outcome}
              </li>
            ))}
          </ul>
          {!!record?.tasks.length && (
            <>
              <h3>Planned work</h3>
              <ul className="journeyList">
                {record.tasks.map((task) => (
                  <li key={task.id}>
                    <Link to={planLink(task)}>{task.title}</Link> ·{" "}
                    {task.date ?? "Undated"}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {tab === "Recovery" && (
        <>
          <h3>Required study order</h3>
          {evidence.missedNodes.has(node.id) && topic && (
            <p>
              Missed coverage remains open.{" "}
              <Link to={studyLink(topic)}>Review catch-up in Studies</Link>
            </p>
          )}
          {!recovery.length && (
            <p>
              No unresolved required relationships are recorded for this
              selection.
            </p>
          )}
          {recovery.length > 0 && (
            <>
              <ol className="journeyList">
                {recovery.map((id) => {
                  const row = evidence.detail(id);
                  const missed = row?.topic
                    ? itemsOf(workspace.allRecords, "lesson").filter((lesson) =>
                        lesson.subject === row.topic?.subject &&
                        recoveryRemaining(lesson, workspace.allRecords).includes(row.topic!.id),
                      )
                    : [];
                  return (
                    <li key={id}>
                      {link(id)}
                      {missed.map((lesson) => {
                        const obligation = pendingAcademicWork(workspace.allRecords, today)
                          .find((item) => item.work?.kind === "recovery" && item.work.id === lesson.id);
                        return obligation ? (
                          <span key={lesson.id}>
                            <Link to={academicWorkLink(obligation, today)}>
                              Open recovery in Planner · {lesson.date}
                            </Link>{" "}
                            <button className="journeyTextButton" onClick={() => start(id, "Learning", lesson.id)}>
                              Start this catch-up
                            </button>
                          </span>
                        ) : null;
                      })}
                      {!missed.length && (
                        <button
                          className="journeyTextButton"
                          onClick={() =>
                            setPlanning({ nodes: [id], purpose: "Learning" })
                          }
                        >
                          Schedule
                        </button>
                      )}
                      {row?.topic.schedule && (
                        <small>Review due {row.topic.schedule.due}</small>
                      )}
                      <button
                        className="journeyTextButton"
                        onClick={() => start(id, "Learning")}
                      >
                        {row ? "Start learning" : "Open to track"}
                      </button>
                    </li>
                  );
                })}
              </ol>
              <button
                className="primary"
                onClick={() =>
                  setPlanning({
                    nodes: [...recovery, ...optional],
                    purpose: "Learning",
                  })
                }
              >
                Review batch plan
              </button>
            </>
          )}
          {!!optional.length && (
            <section>
              <h3>Helpful study</h3>
              <ul className="journeyList">
                {optional.map((id) => (
                  <li key={id}>{link(id)}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {node.sinhalaSource && (
        <p>
          <a href={node.sinhalaSource} target="_blank" rel="noreferrer">
            NIE Sinhala terminology
          </a>
        </p>
      )}
      {node.source && (
        <a
          className="journeySource"
          href={node.source}
          target="_blank"
          rel="noreferrer"
        >
          {node.kind === "unit" || node.kind === "lesson"
            ? "NIE syllabus reference"
            : "Learning breakdown based on the NIE syllabus"}
        </a>
      )}
      {node.supplementarySource && (
        <a
          className="journeySource"
          href={node.supplementarySource}
          target="_blank"
          rel="noreferrer"
        >
          Supplementary NIE teacher guide
        </a>
      )}
    </aside>
  );
}

function JourneyPlan({
  graph,
  evidence,
  ids,
  initial,
  close,
}: {
  graph: AcademicGraph;
  evidence: JourneyEvidence;
  ids: string[];
  initial: Purpose;
  close: () => void;
}) {
  const workspace = useWorkspace();
  const today = useToday();
  const [purpose, setPurpose] = useState(initial);
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState<Record<string, number>>({});
  const [excluded, setExcluded] = useState<string[]>([]);
  const [created, setCreated] = useState<Item<"task">[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canonicalWork = pendingAcademicWork(workspace.allRecords, today);
  const rows = ids.flatMap((id) => {
    const node = graph.nodes.get(id);
    if (!node) return [];
    const topic = graph.topicByNode.get(id);
    const duplicate =
      topic &&
      evidence.tasks
        .get(topic.id)
        ?.find(
          (task) =>
            !task.assessment && !task.work &&
            (purpose === "Revising"
              ? task.purpose === "Revising" && task.revisionCycle === revisionCycleOf(topic)
              : task.purpose !== "Revising" && task.revisionCycle === undefined),
        );
    const canonical = topic
      ? canonicalWork.filter((item) =>
          purpose === "Revising"
            ? item.purpose === "Revising" && item.topic === topic.id
            : item.work?.kind === "recovery" &&
              itemsOf(workspace.allRecords, "lesson").some((lesson) =>
                lesson.id === item.work?.id &&
                lesson.subject === topic.subject &&
                recoveryRemaining(lesson, workspace.allRecords).includes(topic.id),
              ),
        )
      : [];
    const reason = graph.ambiguous.has(id)
      ? "Review the ambiguous Studies mapping"
      : topic && !workspace.topics.leafIds.has(topic.id)
        ? "Choose a study concept below this group"
        : purpose === "Revising" &&
            (!topic?.schedule ||
              today <= (topic.schedule.lastReviewed ?? topic.schedule.enrolled))
          ? "Review is unavailable today"
          : !topic && node.kind !== "concept"
            ? "Choose a study concept below this group"
            : undefined;
    return [{ id, node, topic, duplicate, canonical, reason }];
  });
  const selected = rows.filter(
    (row) => !row.duplicate && !row.canonical.length && !row.reason && !excluded.includes(row.id),
  );
  const canPlan = profileFor(workspace.username)?.planner;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canPlan || !selected.length || selected.length > 100) return;
    setBusy(true);
    setError("");
    try {
      const additions: Item<"topic">[] = [];
      const baselines: Item<"topic">[] = [];
      const tasks = await Promise.all(
        selected.map(async (row, index): Promise<Item<"task">> => {
          const topic = row.topic ?? topicDraft(row.node);
          if (row.topic) baselines.push(row.topic);
          else {
            if (workspace.allRecords.some((entry) => entry.id === topic.id))
              throw Error(
                "A matching topic already exists. Review Studies and try again.",
              );
            additions.push(topic);
          }
          const prefix = "journey-plan-";
          const identity = purpose === "Revising" ? "review" : "study";
          const history = itemsOf(workspace.allRecords, "task").filter(
            (task) =>
              task.id.startsWith(prefix) &&
              task.topic === topic.id &&
              (task.purpose === "Revising") === (purpose === "Revising"),
          );
          const generation = history
            .map((task) => task.id)
            .sort()
            .join(",");
          const digest = await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(`${topic.id}/${identity}/${generation}`),
          );
          const id =
            prefix +
            Array.from(new Uint8Array(digest), (byte) =>
              byte.toString(16).padStart(2, "0"),
            ).join("");
          return {
            ...makeBase(),
            id,
            kind: "task",
            track: "al-2028",
            subject: topic.subject,
            topic: topic.id,
            title: topic.title,
            date,
            minutes:
              minutes[row.id] ??
              (purpose === "Revising"
                ? (topic.reviewMinutes ?? workspace.prefs.reviewEstimateMinutes)
                : (topic.minutes ?? 30)),
            purpose,
            priority: "Normal",
            order: itemsOf(workspace.items, "task").length + index,
          };
        }),
      );
      await workspace.saveMarks([...additions, ...tasks], baselines);
      setCreated(tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="journeyPlan" onSubmit={(event) => void submit(event)}>
      <header>
        <h3>{created ? "Added to Planner" : "Review plan"}</h3>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={close}
        >
          Close
        </button>
      </header>
      {created ? (
        <ol className="journeyList">
          {created.map((task) => (
            <li key={task.id}>
              <Link to={planLink(task)}>{task.title}</Link> · {task.minutes} min
            </li>
          ))}
        </ol>
      ) : (
        <>
          <div className="journeyActions">
            <label>
              Date{" "}
              <input
                type="date"
                value={date}
                required
                min={today}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <InkSelect
              label="Study purpose"
              value={purpose}
              items={options(purposes)}
              onValue={(value) => setPurpose(value as Purpose)}
            />
          </div>
          <ol className="journeyList">
            {rows.map((row) => (
              <li key={row.id}>
                {row.duplicate ? (
                  <Link to={planLink(row.duplicate)}>
                    {row.node.title} · already planned
                  </Link>
                ) : row.canonical.length ? (
                  <p>
                    {row.node.title} · existing canonical work: {row.canonical.map((item) => (
                      <Link key={item.id} to={academicWorkLink(item, today)}>{item.reason} in Planner</Link>
                    ))}
                  </p>
                ) : row.reason ? (
                  <p>
                    {row.node.title} · {row.reason}
                  </p>
                ) : (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        checked={!excluded.includes(row.id)}
                        onChange={(event) =>
                          setExcluded((previous) =>
                            event.target.checked
                              ? previous.filter((id) => id !== row.id)
                              : [...previous, row.id],
                          )
                        }
                      />{" "}
                      {row.node.title}
                    </label>
                    <label>
                      Minutes{" "}
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        required
                        disabled={excluded.includes(row.id)}
                        value={
                          minutes[row.id] ??
                          (purpose === "Revising"
                            ? (row.topic?.reviewMinutes ??
                              workspace.prefs.reviewEstimateMinutes)
                            : (row.topic?.minutes ?? 30))
                        }
                        onChange={(event) =>
                          setMinutes((previous) => ({
                            ...previous,
                            [row.id]: event.target.valueAsNumber,
                          }))
                        }
                      />
                    </label>
                  </>
                )}
              </li>
            ))}
          </ol>
          {!canPlan && <p>Planner is unavailable for this workspace.</p>}
          {selected.length > 100 && <p>Select up to 100 studies per batch.</p>}
          {!selected.length && <p>No new studies selected.</p>}
          {error && <p role="alert">{error}</p>}
          <button
            className="primary"
            disabled={
              busy || !canPlan || !selected.length || selected.length > 100
            }
          >
            {busy ? "Saving…" : `Add ${selected.length} to Planner`}
          </button>
        </>
      )}
    </form>
  );
}
