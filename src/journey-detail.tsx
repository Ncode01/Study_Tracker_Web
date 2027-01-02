import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { learningOf } from "./al";
import { readyForStudy, type AcademicGraph } from "./academic-graph";
import { itemsOf, revisionCycleOf, type Item } from "./domain";
import { CoverageForm } from "./coverage";
import { formatDuration, dayKey } from "./calculations";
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
import { recoveryRemaining, taskCompleted } from "./planning";
import { academicWorkLink, pendingAcademicWork, type AcademicWork } from "./academic-workload";
import {
  directMissedLessonRows,
  directRecoveryConflicts,
  directRecoveryProjection,
  examUrgencyLabel,
} from "./journey-direct-recovery";
import {
  draftJourneyTasks,
  journeyPlanSourceBaselines,
  type JourneyTaskRequest,
  type JourneyWorkIntent,
} from "./journey-planning";

type Purpose = "Learning" | "Practicing" | "Revising";
const independentPurposes = ["Learning", "Practicing"] as const;
const studyLink = (topic: Item<"topic">) =>
  `/syllabus/${topic.subject}?topic=${encodeURIComponent(topic.id)}`;
const planLink = (task: Item<"task">) =>
  `/planner?task=${encodeURIComponent(task.id)}` +
  (task.date ? "&date=" + task.date : "");
const targetsForNodes = (ids: string[], graph: AcademicGraph) => ids.flatMap((id) => {
  const topic = graph.topicByNode.get(id);
  return topic ? [{ nodeId: id, topic }] : [];
});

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
    optionalNodes?: string[];
    recoveryRoute?: boolean;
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
  const canonicalWork = useMemo(
    () => pendingAcademicWork(workspace.allRecords, today, workspace.prefs),
    [workspace.allRecords, today, workspace.prefs],
  );
  const directMissedRows = useMemo(
    () => directMissedLessonRows(
      targetsForNodes(targets, graph), workspace.allRecords, workspace.topics.leafIds, canonicalWork,
    ),
    [targets, graph, workspace.allRecords, workspace.topics.leafIds, canonicalWork],
  );
  const prerequisiteMissedRows = useMemo(
    () => directMissedLessonRows(
      targetsForNodes(recovery, graph), workspace.allRecords, workspace.topics.leafIds, canonicalWork,
    ),
    [recovery, graph, workspace.allRecords, workspace.topics.leafIds, canonicalWork],
  );
  const directRecoveryConflictRows = useMemo(
    () => directRecoveryConflicts(
      targetsForNodes(targets, graph), workspace.allRecords, workspace.topics.leafIds, canonicalWork,
    ),
    [targets, graph, workspace.allRecords, workspace.topics.leafIds, canonicalWork],
  );
  const prerequisiteRecoveryConflictRows = useMemo(
    () => directRecoveryConflicts(
      targetsForNodes(recovery, graph), workspace.allRecords, workspace.topics.leafIds, canonicalWork,
    ),
    [recovery, graph, workspace.allRecords, workspace.topics.leafIds, canonicalWork],
  );
  const validRecoveryNodeIds = new Set(
    [...directMissedRows, ...prerequisiteMissedRows]
      .flatMap((row) => row.targets.map((target) => target.nodeId)),
  );
  const conflictNodeIds = new Set([
    ...directRecoveryConflictRows.map((row) => row.target.nodeId),
    ...prerequisiteRecoveryConflictRows.map((row) => row.target.nodeId),
  ]);
  const optional = [
    ...new Set(
      targets.flatMap((id) =>
        graph.readiness(id).helpful.map((path) => path.id),
      ),
    ),
  ].filter((id) =>
    !targets.includes(id) &&
    !recovery.includes(id) &&
    !directMissedRows.some((row) => row.targets.some((target) => target.nodeId === id)) &&
    !conflictNodeIds.has(id),
  );
  const batchNodes = [...new Set([
    ...recovery.filter((id) => !conflictNodeIds.has(id) || validRecoveryNodeIds.has(id)),
    ...directMissedRows.flatMap((row) => row.targets.map((target) => target.nodeId)),
    ...optional,
  ])];
  const paths = (way: "up" | "down") => {
    return graph.connections(node.id, way, {
      direct: edges.direct,
      scope: "same-subject",
    }, edges.helpful).filter((path) => {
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
  const obligationsFor = (id: string) => {
    const tracked = graph.topicByNode.get(id);
    if (!tracked) return [];
    return canonicalWork.filter((work) =>
      (work.purpose === "Revising" && work.topic === tracked.id) ||
      (work.work?.kind === "recording" &&
        work.occurrence?.occurrence.change?.topicIds?.includes(tracked.id)),
    );
  };
  const link = (id: string) => (
    <button type="button" className="journeyTextButton" onClick={() => choose(id)}>
      {title(id)}
    </button>
  );

  function urgency(id: string, required: boolean) {
    if (!required) return "Helpful";
    const destination = graph.topicByNode.get(id);
    if (!destination) return "Curriculum connection";
    if (
      evidence.upcoming.some(
        (row) =>
          row.topicIds?.includes(destination.id),
      )
    )
      return "Required for a dated upcoming class";
    const current = [...evidence.positions.values()].find((position) => position.nodes.has(id));
    if (current) return `Required at ${current.name}’s recorded position`;
    const examLabel = examUrgencyLabel(destination, today, evidence.exams);
    if (examLabel) return examLabel;
    return "Curriculum connection";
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
    const currentRecovery = recoveryLessonId
      ? directRecoveryProjection(
          [{ nodeId: id, topic: tracked }],
          workspace.allRecords,
          workspace.topics.leafIds,
          pendingAcademicWork(workspace.allRecords, today, workspace.prefs),
        )
      : undefined;
    const recoveryRow = currentRecovery?.rows.find((row) => row.lesson.id === recoveryLessonId);
    const lesson = recoveryRow?.lesson;
    if (recoveryLessonId && !lesson) {
      setError("This catch-up is no longer a unique canonical recovery. Review conflicting lesson tasks in Planner.");
      return;
    }
    const work = lesson ? { kind: "recovery" as const, id: lesson.id } : undefined;
    focus({
      subject: tracked.subject,
      topic: tracked.id,
      purpose,
      task: work ? recoveryRow?.obligation.task?.id : task?.id,
      planId: work ? recoveryRow?.obligation.task?.id : task?.id,
      work,
      reviewCycle: purpose === "Revising" ? revisionCycleOf(tracked) : undefined,
    });
  }

  function pathList(way: "up" | "down") {
    const entries = paths(way);
    const groups = new Map<string, typeof entries>();
    for (const path of entries.slice(0, graphLimit)) {
      const lesson = way === "down" && graph.path(path.id).find(({ kind }) => kind === "lesson");
      const group = lesson ? lesson.id : "";
      const list = groups.get(group) ?? [];
      list.push(path);
      groups.set(group, list);
    }
    return (
      <section>
        <h3>{way === "up" ? "Prerequisites" : "Future impact"}</h3>
        {way === "down" && <p className="muted">Known same-subject paths. Unresearched connections may be missing.</p>}
        {!entries.length && (
          <p>
            {way === "up"
              ? "No prerequisite relationships match these filters."
              : "No downstream relationships match these filters."}
          </p>
        )}
        {[...groups].map(([group, pathsInGroup]) => <div key={group}>
        {group && <h4>{graph.path(group).filter(({ kind }) => kind === "unit" || kind === "lesson").map(({ title }) => title).join(" · ")}</h4>}
        <ul className="journeyList">
          {pathsInGroup.map((path) => {
            const required = path.edges.every(
              (edge) => edge.kind === "required",
            );
            const destination = graph.nodes.get(path.id);
            const chain = way === "up" ? [...path.edges].reverse() : path.edges;
            return (
              <li key={path.id}>
                {link(path.id)}
                <small>
                  {way === "up"
                    ? `${required ? "Required" : "Helpful"} · ${graph.topicByNode.has(path.id) ? learningOf(graph.topicByNode.get(path.id)!) : "Unverified"}`
                    : `${urgency(path.id, required)} · ${destination?.readinessScope
                      ? destination.prerequisiteResearchStatus === "unresolved" ? "Term 1–2 · research open" : "Term 1–2"
                      : destination?.kind === "workspace" ? "Studies" : "Known later connection"}`}
                  {path.edges.length > 1 ? " · indirect" : " · direct"}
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
                {path.helpfulAlternative && <details>
                  <summary>Helpful alternative</summary>
                  <ol>
                    {(way === "up" ? [...path.helpfulAlternative].reverse() : path.helpfulAlternative).map((edge) => (
                      <li key={edge.id}>{title(edge.prerequisite)} → {title(edge.dependent)}. {edge.why}</li>
                    ))}
                  </ol>
                </details>}
              </li>
            );
          })}
        </ul>
        </div>)}
        {entries.length > graphLimit && (
          <button
            type="button"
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
        <button type="button" className="secondary" onClick={close}>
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
      {node.conditions && <p className="muted">{node.conditions}</p>}
      {node.translationStatus === "unresolved" && <small>Sinhala terminology unverified</small>}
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
          <button type="button" className="secondary" onClick={() => expand(node.id)}>
            Open {node.kind}
          </button>
        )}
        {concept && !topic && !graph.ambiguous.has(node.id) && (
          <button
            type="button"
            className="primary"
            disabled={!subject || busy || !!notice}
            onClick={() => void track()}
          >
            Track in Studies
          </button>
        )}
        {topic && <Link className="secondary" to={studyLink(topic)}>Open in Studies</Link>}
        {leaf && topic && (
          <>
            <button
              type="button"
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
              type="button"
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
                  type="button"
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
            type="button"
            className="secondary"
            onClick={() =>
              setPlanning({ nodes: [node.id], purpose: "Learning" })
            }
          >
            Add to plan
          </button>
        )}
      </div>
      {error && (
        <p role="alert">
          {error}
          {error.startsWith("This catch-up is no longer a unique canonical recovery") && (
            <>{" "}<Link to="/planner">Review conflicting lesson tasks in Planner</Link></>
          )}
        </p>
      )}
      {notice && !topic && <p role="status">{notice}</p>}
      {planning && (
        <JourneyPlan
          key={planning.nodes.join("|") + planning.purpose}
          graph={graph}
          evidence={evidence}
          ids={planning.nodes}
          optionalIds={planning.optionalNodes ?? []}
          recoveryRoute={planning.recoveryRoute ?? false}
          initial={planning.purpose}
          close={() => setPlanning(undefined)}
        />
      )}
      <nav className="journeyTabs" aria-label="Topic details">
        {(["Dependencies", "Class & history", "Recovery"] as const).map(
          (name) => (
            <button
              type="button"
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
          {concept && node.prerequisiteResearchStatus === "foundational" && (
            <p className="muted">Foundational within this subject route.</p>
          )}
          {node.prerequisiteResearchStatus === "reviewed" && readiness.unresolvedResearch.length > 0 && (
            <p className="muted">Direct prerequisites reviewed. Some upstream research remains open.</p>
          )}
          {node.scopeNote && <p className="muted">{node.scopeNote}</p>}
          {node.foundation && (
            <section>
              <h3>External foundation to check</h3>
              <p>{node.foundation}</p>
              {node.foundationSource && node.foundationReference ? (
                <small>
                  <a href={node.foundationSource} target="_blank" rel="noreferrer">
                    {node.foundationReference}
                  </a>
                </small>
              ) : (
                <small>Suggested background · source not verified</small>
              )}
              <p className="muted">
                Curriculum exposure is not tracked completion or verified mastery.
              </p>
            </section>
          )}
          {concept &&
            node.prerequisiteResearchStatus === "unresolved" &&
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
            <button type="button" className="secondary" onClick={() => setCoverage({})}>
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
                    type="button"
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
                  type="button"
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
          {!!directMissedRows.length && (
            <section>
              <h3>Missed lessons in this selection</h3>
              <ul className="journeyList">
                {directMissedRows.map((row) => (
                  <li key={row.lesson.id}>
                    <span>{evidence.className(row.lesson)} · {row.lesson.date}</span>
                    <p>
                      Remaining selected topics: {row.targets.map((target) => title(target.nodeId)).join(", ")}
                    </p>
                    <Link to={academicWorkLink(row.obligation, today)}>
                      Open recovery in Planner · {row.lesson.date}
                    </Link>
                    <div className="actions">
                      {row.targets.map((target) => (
                        <button
                          type="button"
                          key={target.topic.id}
                          className="journeyTextButton"
                          onClick={() => start(target.nodeId, "Learning", row.lesson.id)}
                        >
                          Start catch-up: {title(target.nodeId)}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {evidence.missedNodes.has(node.id) && topic &&
            !directMissedRows.some((row) => row.targets.some((target) => target.topic.id === topic.id)) &&
            !directRecoveryConflictRows.some((row) => row.target.topic.id === topic.id) && (
            <p>
              Missed coverage remains open.{" "}
              <Link to={studyLink(topic)}>Review catch-up in Studies</Link>
            </p>
          )}
          {!!directRecoveryConflictRows.length && (
            <section aria-label="Recovery tasks need review">
              <h3>Recovery tasks need review</h3>
              <ul className="journeyList">
                {directRecoveryConflictRows.map(({ lesson, target }) => (
                  <li key={`${lesson.id}:${target.topic.id}`}>
                    {title(target.nodeId)} · {lesson.date} · conflicting canonical recovery records.{" "}
                    <Link to={studyLink(target.topic)}>Review in Studies</Link>{" · "}
                    <Link to="/planner">Review in Planner</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <h3>Required study order</h3>
          {!recovery.length && (
            <p>
              No unresolved required relationships are recorded for this
              selection.
            </p>
          )}
          {recovery.length > 0 && (
            <>
              {recovery.some((id) => graph.nodes.get(id)?.prerequisiteResearchStatus === "unresolved") && (
                <p className="muted">Some steps still have open prerequisite research.</p>
              )}
              <ol className="journeyList">
                {recovery.map((id) => {
                  const row = evidence.detail(id);
                  const missedTopicId = row?.topic?.id;
                  const missed = row?.topic
                    ? prerequisiteMissedRows.filter((lesson) =>
                        lesson.targets.some((target) => target.topic.id === row.topic?.id),
                      )
                    : [];
                  const conflict = row?.topic && prerequisiteRecoveryConflictRows.some(
                    (entry) => entry.target.topic.id === row.topic?.id,
                  );
                  const obligations = obligationsFor(id);
                  return (
                    <li key={id}>
                      {link(id)}
                      {missed.map((lesson) => (
                          <span key={lesson.lesson.id}>
                            <Link to={academicWorkLink(lesson.obligation, today)}>
                              Open recovery in Planner · {lesson.lesson.date}
                            </Link>{" "}
                            {lesson.targets.filter((target) => target.topic.id === missedTopicId).map((target) => (
                              <button
                                type="button"
                                key={target.topic.id}
                                className="journeyTextButton"
                                onClick={() => start(target.nodeId, "Learning", lesson.lesson.id)}
                              >
                                Start catch-up: {title(target.nodeId)}
                              </button>
                            ))}
                          </span>
                      ))}
                      {conflict && (
                        <p>
                          Conflicting recovery records. <Link to="/planner">Review in Planner</Link>
                        </p>
                      )}
                      {!missed.length && !conflict && !obligations.length && (
                        <button
                          type="button"
                          className="journeyTextButton"
                          onClick={() =>
                            setPlanning({ nodes: [id], purpose: "Learning", recoveryRoute: true })
                          }
                        >
                          Schedule
                        </button>
                      )}
                      {obligations.map((work) => (
                        <span key={work.id}>
                          <Link to={academicWorkLink(work, today)}>
                            {work.purpose === "Revising" ? "Open current revision" : "Open recording"} · {work.date}
                          </Link>{" "}
                          {work.purpose === "Revising" && !missed.length && !conflict && (
                            <button type="button" className="journeyTextButton" onClick={() => start(id, "Revising")}>Start review</button>
                          )}
                        </span>
                      ))}
                      {!conflict && !missed.length && !obligations.length && (
                        <button
                          type="button"
                          className="journeyTextButton"
                          onClick={() => start(id, "Learning")}
                        >
                          {row ? "Start learning" : "Open to track"}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          {!!batchNodes.length && (
            <button type="button" className="primary" onClick={() => setPlanning({
              nodes: batchNodes,
              purpose: "Learning",
              optionalNodes: optional,
              recoveryRoute: true,
            })}>
              {recovery.length || directMissedRows.length ? "Review batch plan" : "Review optional study plan"}
            </button>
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
  optionalIds,
  recoveryRoute,
  initial,
  close,
}: {
  graph: AcademicGraph;
  evidence: JourneyEvidence;
  ids: string[];
  optionalIds: string[];
  recoveryRoute: boolean;
  initial: Purpose;
  close: () => void;
}) {
  const workspace = useWorkspace();
  const today = useToday();
  const [purpose, setPurpose] = useState<"Learning" | "Practicing">(
    initial === "Practicing" ? "Practicing" : "Learning",
  );
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState<Record<string, number>>({});
  const [genericSelected, setGenericSelected] = useState<string[]>([]);
  const [canonicalSelected, setCanonicalSelected] = useState<string[]>([]);
  const [prepared, setPrepared] = useState<{
    requests: JourneyTaskRequest[];
    changes: Item[];
    baselines: Item[];
    intent: JourneyWorkIntent;
    date: string;
    receipts: Awaited<ReturnType<typeof draftJourneyTasks>>["receipts"];
    separateExisting: Item<"task">[];
  }>();
  const [created, setCreated] = useState<typeof prepared>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canonicalWork = pendingAcademicWork(workspace.allRecords, today, workspace.prefs);
  const recoveryProjection = directRecoveryProjection(
    ids.flatMap((id) => {
      const topic = graph.topicByNode.get(id);
      return topic ? [{ nodeId: id, topic }] : [];
    }),
    workspace.allRecords,
    workspace.topics.leafIds,
    canonicalWork,
  );
  const validRecoveryTopics = new Map(
    recoveryProjection.rows.map((row) => [
      row.lesson.id,
      new Set(row.targets.map((target) => target.topic.id)),
    ]),
  );
  const rows = ids.flatMap((id) => {
    const node = graph.nodes.get(id);
    if (!node) return [];
    const topic = graph.topicByNode.get(id);
    const draft =
      topic ?? (node.kind === "concept" ? topicDraft(node) : undefined);
    const reason = graph.ambiguous.has(id)
      ? "Review the ambiguous Studies mapping"
      : topic && !workspace.topics.leafIds.has(topic.id)
        ? "Choose a study concept below this group"
        : !topic && node.kind !== "concept"
          ? "Choose a study concept below this group"
          : undefined;
    const duplicate =
      topic &&
      evidence.tasks
        .get(topic.id)
        ?.find(
          (task) =>
            !task.assessment &&
            !task.work &&
            task.revisionCycle === undefined &&
            !task.retestOf &&
            (task.purpose ?? "Learning") === purpose &&
            !taskCompleted(task, workspace.allRecords),
        );
    const taskLinkOnly =
      duplicate &&
      (duplicate.date ||
        duplicate.startMinute !== undefined ||
        duplicate.slotMinutes !== undefined ||
        duplicate.locked ||
        itemsOf(workspace.allRecords, "block").some(
          (block) => block.task === duplicate.id,
        ));
    const recording = recoveryRoute && canonicalWork.find((work) =>
      work.work?.kind === "recording" && topic && work.occurrence?.occurrence.change?.topicIds?.includes(topic.id));
    return [{ id, node, topic, draft, duplicate, taskLinkOnly, reason, recording }];
  });
  const workRows = (() => {
    const byTopic = new Map(
      rows.flatMap((row) => (row.topic ? [[row.topic.id, row] as const] : [])),
    );
    const grouped = new Map<
      string,
      {
        key: string;
        kind: "recovery" | "revision";
        work: AcademicWork;
        scope: Item<"topic">[];
      }
    >();
    for (const row of rows) {
      const topic = row.topic;
      if (!topic || row.reason || !workspace.topics.leafIds.has(topic.id)) continue;
      for (const work of canonicalWork) {
        if (work.work?.kind !== "recovery") continue;
        if (!validRecoveryTopics.get(work.work.id)?.has(topic.id)) continue;
        const lesson = itemsOf(workspace.allRecords, "lesson").find(
          (item) => item.id === work.work?.id,
        );
        if (
          !lesson ||
          lesson.subject !== topic.subject ||
          !recoveryRemaining(lesson, workspace.allRecords).includes(topic.id)
        )
          continue;
        const key = `recovery:${lesson.id}`;
        const group = grouped.get(key) ?? {
          key,
          kind: "recovery" as const,
          work,
          scope: [],
        };
        if (!group.scope.some((entry) => entry.id === topic.id))
          group.scope.push(topic);
        grouped.set(key, group);
      }
      for (const work of canonicalWork) {
        if (
          work.purpose !== "Revising" ||
          work.topic !== topic.id ||
          work.revisionCycle !== revisionCycleOf(topic)
        )
          continue;
        const key = `revision:${topic.id}:${work.revisionCycle}`;
        grouped.set(key, { key, kind: "revision", work, scope: [topic] });
      }
    }
    return [...grouped.values()].map((row) => {
      const matchingTasks = itemsOf(workspace.allRecords, "task").filter((task) =>
          row.kind === "recovery"
            ? task.work?.kind === "recovery" && task.work.id === row.work.id
            : task.topic === row.work.topic &&
              task.revisionCycle === row.work.revisionCycle,
        );
      const associatedTask =
        matchingTasks.find((task) => !taskCompleted(task, workspace.allRecords)) ??
        row.work.task ??
        matchingTasks[0];
      return {
        ...row,
        work: { ...row.work, task: associatedTask },
        scope: row.scope.filter((topic) => byTopic.has(topic.id)),
      };
    });
  })();
  const canonicalTopics = new Set(workRows.flatMap((row) => row.scope.map(({ id }) => id)));
  if (recoveryRoute) {
    for (const row of recoveryProjection.conflicts) canonicalTopics.add(row.target.topic.id);
  }
  const showIndependent = (row: typeof rows[number]) => !recoveryRoute ||
    (!row.recording && (!row.topic || !canonicalTopics.has(row.topic.id)));
  const genericRows = rows.filter((row) => showIndependent(row) && !row.reason && row.draft);
  const selectedGeneric = genericRows.filter(
    (row) =>
      genericSelected.includes(row.id) && (!row.duplicate || !row.taskLinkOnly),
  );
  const selectedCanonical = workRows.filter(
    (row) =>
      canonicalSelected.includes(row.key) &&
      !(
        row.kind === "revision" &&
        row.scope[0]?.schedule &&
        date <=
          (row.scope[0].schedule.lastReviewed ?? row.scope[0].schedule.enrolled)
      ) &&
      !(
        row.work.task &&
        (row.work.task.date ||
          row.work.task.startMinute !== undefined ||
          row.work.task.slotMinutes !== undefined ||
          row.work.task.locked ||
          taskCompleted(row.work.task, workspace.allRecords) ||
          itemsOf(workspace.allRecords, "block").some(
            (block) => block.task === row.work.task?.id,
          ))
      ),
  );
  const staleSelection = canonicalSelected.length !== selectedCanonical.length ||
    genericSelected.length !== selectedGeneric.length;
  const canPlan = profileFor(workspace.username)?.planner;
  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (staleSelection) {
      setError("Some selected Journey work changed or is no longer eligible. Clear the selections and refresh the plan.");
      return;
    }
    if (
      busy ||
      !canPlan ||
      prepared ||
      (!selectedGeneric.length && !selectedCanonical.length)
    )
      return;
    setBusy(true);
    setError("");
    try {
      const additions = selectedGeneric
        .filter((row) => !row.topic)
        .map((row) => row.draft!);
      if (
        additions.some((topic) =>
          workspace.allRecords.some((item) => item.id === topic.id),
        )
      )
        throw Error(
          "A matching record already exists. Refresh the Journey and review Studies before planning.",
        );
      const requests: JourneyTaskRequest[] = [
        ...selectedGeneric.map((row): JourneyTaskRequest => ({
          kind: "generic",
          topicId: row.draft!.id,
          date,
          minutes: minutes[`${row.id}:${purpose}`] ?? row.draft!.minutes ?? 30,
          purpose,
        })),
        ...selectedCanonical.map((row): JourneyTaskRequest =>
          row.kind === "recovery"
            ? {
                kind: "recovery",
                lessonId: row.work.work!.id,
                date,
                selectedTopicIds: row.scope.map((topic) => topic.id),
              }
            : {
                kind: "revision",
                topicId: row.work.topic!,
                revisionCycle: row.work.revisionCycle!,
                date,
              },
        ),
      ];
      const activeWork: NonNullable<JourneyWorkIntent["activeWork"]> =
        selectedCanonical.map((row) =>
          row.kind === "recovery"
            ? {
                kind: "recovery",
                lessonId: row.work.work!.id,
                selectedTopicIds: row.scope.map((topic) => topic.id),
                date,
              }
            : {
                kind: "revision",
                topicId: row.work.topic!,
                revisionCycle: row.work.revisionCycle!,
                date,
              },
        );
      const selectedTopicIds = [
        ...new Set([
          ...selectedGeneric.map((row) => row.draft!.id),
          ...selectedCanonical.flatMap((row) =>
            row.scope.map((topic) => topic.id),
          ),
        ]),
      ];
      const intent: JourneyWorkIntent = {
        selectedTopicIds,
        independentPurposes: selectedGeneric.length ? [purpose] : [],
        activeWork,
      };
      const withAdditions = [...workspace.allRecords, ...additions];
      const drafted = await draftJourneyTasks(requests, withAdditions);
      const changes = [...additions, ...drafted.changes];
      if (changes.length > 100)
        throw Error("Plan at most 100 Journey items per batch.");
      const baselines = journeyPlanSourceBaselines(
        workspace.allRecords,
        intent,
        drafted.baselines,
      );
      setPrepared({
        requests,
        changes,
        baselines,
        intent,
        date,
        receipts: drafted.receipts,
        separateExisting: drafted.separateExisting,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  async function confirmPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !prepared || !canPlan) return;
    setBusy(true);
    setError("");
    try {
      await workspace.saveJourneyPlan(
        prepared.changes,
        prepared.baselines,
        prepared.intent,
      );
      setCreated(prepared);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  const displayedRows = selectedGeneric.length + selectedCanonical.length;
  const canonicalLink = (work: AcademicWork, linkDate: string) =>
    work.task ? planLink(work.task) : academicWorkLink(work, linkDate);
  return (
    <form
      className="journeyPlan"
      onSubmit={(event) => void (prepared ? confirmPlan(event) : preview(event))}
    >
      <header>
        <h3>
          {created
            ? "Added to Planner"
            : prepared
              ? "Review batch"
              : "Plan Journey work"}
        </h3>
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
        <>
          <p>
            Planner tasks were added. Existing placements and study history were
            preserved.
          </p>
          <ol className="journeyList">
            {created.receipts.map((receipt, index) => {
              const task = [...created.changes, ...workspace.allRecords].find(
                (item) => item.kind === "task" && item.id === receipt.id,
              );
              const request = created.requests[index];
              const row = request?.kind === "recovery"
                ? canonicalWork.find((work) => work.work?.kind === "recovery" && work.work.id === request.lessonId)
                : request?.kind === "revision"
                  ? canonicalWork.find((work) => work.topic === request.topicId && work.revisionCycle === request.revisionCycle)
                  : undefined;
              return (
                <li key={`${receipt.kind}:${receipt.id}`}>
                  {task?.kind === "task" ? (
                    <>
                      <Link to={planLink(task)}>{task.title}</Link>
                      {row && <> · <Link to={academicWorkLink(row, created.date)}>academic work</Link></>}
                    </>
                  ) : row ? (
                    <Link to={canonicalLink(row, created.date)}>
                      {row.title}
                    </Link>
                  ) : (
                    receipt.id
                  )}
                  {` · ${receipt.status}`}
                </li>
              );
            })}
          </ol>
          {created.separateExisting.length > 0 && (
            <p>
              Other work stayed separate:{" "}
              {created.separateExisting.map((task, index) => (
                <span key={task.id}>
                  {index > 0 ? "; " : ""}
                  <Link to={planLink(task)}>{task.title}</Link>
                </span>
              ))}
            </p>
          )}
        </>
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
                disabled={Boolean(prepared)}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <InkSelect
              label="Independent purpose"
              value={purpose}
              items={options([...independentPurposes])}
              disabled={Boolean(prepared)}
              onValue={(value) =>
                setPurpose(value as "Learning" | "Practicing")
              }
            />
          </div>
          <h4>Canonical work</h4>
          {!!recoveryProjection.conflicts.length && (
            <p role="status">
              {recoveryProjection.conflicts.length} missed lesson recovery
              {recoveryProjection.conflicts.length === 1 ? " has" : "s have"} conflicting
              canonical records and were omitted from this plan.{" "}
              <Link to="/planner">Review conflicting lesson tasks in Planner</Link>
            </p>
          )}
          <ol className="journeyList">
            {rows.filter(({ recording }) => recording).map(({ id, node, recording }) => recording && (
              <li key={id}><Link to={academicWorkLink(recording, date)}>{node.title} · {recording.title}</Link></li>
            ))}
            {workRows.length === 0 && !rows.some(({ recording }) => recording) && (
              <li>
                No pending recovery or current-cycle revision work for these
                concepts.
              </li>
            )}
            {workRows.map((row) => {
              const task = row.work.task;
              const linkOnly = Boolean(
                task &&
                (task.date ||
                  task.startMinute !== undefined ||
                  task.slotMinutes !== undefined ||
                  task.locked ||
                  taskCompleted(task, workspace.allRecords) ||
                  itemsOf(workspace.allRecords, "block").some(
                    (block) => block.task === task.id,
                  )),
              );
              const revisionTopic =
                row.kind === "revision" ? row.scope[0] : undefined;
              const revisionTooEarly =
                revisionTopic?.schedule &&
                date <=
                  (revisionTopic.schedule.lastReviewed ??
                    revisionTopic.schedule.enrolled);
              const selected = canonicalSelected.includes(row.key);
              const lesson =
                row.kind === "recovery"
                  ? itemsOf(workspace.allRecords, "lesson").find(
                      (item) => item.id === row.work.work?.id,
                    )
                  : undefined;
              const label =
                row.kind === "recovery"
                  ? `${lesson?.date ?? row.work.date} · ${lesson?.source ?? "lesson"} · ${row.scope.map((topic) => topic.title).join(", ")}`
                  : `${row.work.date} · ${row.work.title} · revision cycle ${row.work.revisionCycle}`;
              return (
                <li key={row.key}>
                  {linkOnly ? (
                    <p>
                      <Link to={canonicalLink(row.work, date)}>
                        {label} · already placed or completed
                      </Link>
                    </p>
                  ) : revisionTooEarly ? (
                    <p>
                      {label} · choose a date after the last review or
                      enrollment
                    </p>
                  ) : (
                    <label>
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={Boolean(prepared)}
                        onChange={(event) =>
                          setCanonicalSelected((previous) =>
                            event.target.checked
                              ? [...previous, row.key]
                              : previous.filter((key) => key !== row.key),
                          )
                        }
                      />{" "}
                      {label}
                    </label>
                  )}
                  {!linkOnly && !revisionTooEarly && (
                    <p>
                      {row.work.reason} · {row.work.minutes} min remaining ·{" "}
                      {row.scope.length} selected topic
                      {row.scope.length === 1 ? "" : "s"}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <h4>Independent work</h4>
          <ol className="journeyList">
            {rows.filter(showIndependent).map((row) => (
              <li key={row.id}>
                {row.reason ? (
                  <p>
                    {row.node.title} · {row.reason}
                  </p>
                ) : row.duplicate && row.taskLinkOnly ? (
                  <p>
                    <Link to={planLink(row.duplicate)}>
                      {row.node.title} · existing {purpose.toLowerCase()} task
                      unchanged
                    </Link>
                  </p>
                ) : (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        checked={genericSelected.includes(row.id)}
                        disabled={Boolean(prepared)}
                        onChange={(event) =>
                          setGenericSelected((previous) =>
                            event.target.checked
                              ? [...previous, row.id]
                              : previous.filter((id) => id !== row.id),
                          )
                        }
                      />{" "}
                      {row.node.title}
                      {optionalIds.includes(row.id) ? " · helpful (optional)" : ""}
                      {!row.topic ? " · tracked topic will be added" : ""}
                    </label>
                    <label>
                      {row.duplicate ? "Existing total minutes " : "Minutes "}
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        required
                        disabled={
                          Boolean(prepared) || !genericSelected.includes(row.id) || Boolean(row.duplicate)
                        }
                        value={
                          row.duplicate?.minutes ?? minutes[`${row.id}:${purpose}`] ??
                          row.draft?.minutes ??
                          30
                        }
                        onChange={(event) =>
                          setMinutes((previous) => ({
                            ...previous,
                            [`${row.id}:${purpose}`]:
                              event.target.valueAsNumber,
                          }))
                        }
                      />
                    </label>
                    {row.duplicate && (
                      <p>
                        Existing undated task will keep its ID and details; only
                        its date can be assigned.
                      </p>
                    )}
                  </>
                )}
              </li>
            ))}
          </ol>
          {prepared ? (
            <section aria-label="Batch preview">
              <h4>Preview · {prepared.changes.length} record changes</h4>
              <p>
                Date {prepared.date}. {prepared.requests.length} selected work
                items; total estimates remain unchanged for existing tasks.
              </p>
              <ul className="journeyList">
                {prepared.receipts.map((receipt, index) => {
                  const task = [
                    ...prepared.changes,
                    ...workspace.allRecords,
                  ].find(
                    (item) => item.kind === "task" && item.id === receipt.id,
                  );
                  const request = prepared.requests[index];
                  const canonicalRow = request?.kind === "recovery"
                    ? workRows.find((row) => row.kind === "recovery" && row.work.work?.id === request.lessonId)
                    : request?.kind === "revision"
                      ? workRows.find((row) => row.kind === "revision" && row.work.topic === request.topicId && row.work.revisionCycle === request.revisionCycle)
                      : undefined;
                  return (
                    <li key={`${receipt.kind}:${receipt.id}`}>
                      {task?.kind === "task" ? (
                        <>
                          <Link to={planLink(task)}>{task.title}</Link>
                          {canonicalRow && <> · <Link to={academicWorkLink(canonicalRow.work, prepared.date)}>academic work</Link></>}
                        </>
                      ) : (
                        canonicalRow ? <Link to={academicWorkLink(canonicalRow.work, prepared.date)}>academic work · {receipt.kind}</Link> : receipt.id
                      )}
                      {` · ${receipt.status}`}
                      {task?.kind === "task" && task.minutes !== undefined
                        ? ` · ${task.minutes} min total estimate`
                        : ""}
                    </li>
                  );
                })}
              </ul>
              {prepared.separateExisting.map((task) => (
                <p key={task.id}>
                  Kept separate:{" "}
                  <Link to={planLink(task)}>
                    {task.title} · {task.purpose ?? "Learning"}
                  </Link>
                </p>
              ))}
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setPrepared(undefined);
                  setError("");
                }}
              >
                Edit selection
              </button>
            </section>
          ) : null}
          {!canPlan && <p>Planner is unavailable for this workspace.</p>}
          {staleSelection && !prepared && (
            <div role="alert">
              <p>Some selected Journey work changed or is no longer eligible. Clear the stale selection before continuing.</p>
              <button type="button" className="secondary" disabled={busy} onClick={() => {
                setGenericSelected([]);
                setCanonicalSelected([]);
                setError("");
              }}>Clear stale selections</button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {error && prepared && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setPrepared(undefined);
                setError("");
              }}
            >
              Refresh plan from current records
            </button>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              !canPlan ||
              (!prepared && !displayedRows) ||
              Boolean(prepared && created)
            }
          >
            {busy
              ? "Saving…"
              : prepared
                ? "Confirm and add batch"
                : `Preview ${displayedRows} selected item${displayedRows === 1 ? "" : "s"}`}
          </button>
        </>
      )}
    </form>
  );
}
