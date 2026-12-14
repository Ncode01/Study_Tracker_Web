import { PilotMap } from "./pilot-map";

import { Masthead } from "./notebook-ui";
import { profileFor, palette } from "./pilot";
import { subjectGroup } from "./notebook-data";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  coverageForTopic,
  dueRevisions,
  gapLabels,
  learningOf,
  sourceLabels,
  sources,
  topicGaps,
  upcomingExams,
} from "./al";
import { formatDuration } from "./calculations";
import { CoverageForm } from "./coverage";
import { curriculumSources, starterPreview } from "./curriculum";
import { PageHeader } from "./dashboard";
import {
  backupSchema,
  itemsOf,
  makeBase,
  prepareImport,
  type Item,
} from "./domain";
import { ExamForm, ExamSummary } from "./exams";
import { download } from "./records";
import { StudyDialog, useToday } from "./study-ui";
import { ContextRecords, TopicDetail } from "./topic-detail";
import { useWorkspace } from "./workspace";

const coverageLabels = {
  unknown: "Unknown",
  covered: "Covered",
  "not-recorded": "Not recorded",
  "not-applicable": "Not applicable",
};
const filters = [
  "All",
  "Exam",
  "Gaps",
  "Revision due",
  "Missed",
  "School backlog",
  "Class backlog",
  "Weak",
  "Not started",
  "Confident",
] as const;
type Filter = (typeof filters)[number];
type Dialog =
  | { kind: "topic"; id: string }
  | { kind: "lesson"; lesson?: Item<"lesson"> }
  | { kind: "exam"; exam?: Item<"exam"> }
  | {
      kind: "import";
      rows: Item<"topic">[];
      skipped: string[];
      starter: boolean;
    };
export function Syllabus() {
  const { subject: id } = useParams();
  const [params] = useSearchParams();
  const { items, topics, lessons, prefs } = useWorkspace();
  const today = useToday();
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const selected = subjects.find((subject) => subject.id === id);
  const overdue = useMemo(
    () => new Set(dueRevisions(topics, today).map((topic) => topic.id)),
    [topics, today],
  );
  const pilot = profileFor(useWorkspace().username);
  const header = pilot ? (
    <Masthead title="My Studies" note="A/L 2028 · Physical Science" art="pen" />
  ) : null;
  if (selected)
    return (
      <>
        {header}
        {pilot && (
          <nav className="subjectTabs" aria-label="Subjects">
            {subjects.map((s) => (
              <Link
                key={s.id}
                aria-current={selected.id === s.id ? "page" : undefined}
                style={
                  {
                    "--marker": palette[subjectGroup(s.id)],
                  } as React.CSSProperties
                }
                to={"/syllabus/" + s.id}
              >
                {s.title}
              </Link>
            ))}
          </nav>
        )}
        <SubjectMap key={selected.id} subject={selected} />
      </>
    );
  const grouped = subjects.map((subject) => {
    const leaves = topics.under(subject.id);
    return {
      subject,
      leaves,
      confident: leaves.filter((topic) => learningOf(topic) === "Confident")
        .length,
      school: leaves.filter(
        (topic) =>
          coverageForTopic(topic, lessons, prefs).school.status === "covered",
      ).length,
      tuition: leaves.filter(
        (topic) =>
          coverageForTopic(topic, lessons, prefs).tuition.status === "covered",
      ).length,
      due: leaves.filter((topic) => overdue.has(topic.id)).length,
    };
  });
  const math = grouped.filter(({ subject }) =>
    ["al-2028-subject-0", "al-2028-subject-1"].includes(subject.id),
  );
  return (
    <>
      {header ?? (
        <PageHeader title="Syllabus" description="A/L 2028 Physical Science" />
      )}
      <div className="sf-stack">
        {grouped.map(({ subject, leaves, confident, school, tuition, due }) => (
          <Link
            className="panel inset sf-subject"
            style={
              pilot
                ? ({
                    "--marker": palette[subjectGroup(subject.id)],
                  } as React.CSSProperties)
                : undefined
            }
            key={subject.id}
            to={
              "/syllabus/" +
              subject.id +
              (params.has("context")
                ? "?context=" + encodeURIComponent(params.get("context") ?? "")
                : "")
            }
          >
            <h2>{subject.title}</h2>
            <p>
              {leaves.length} topics · {confident} confident · {school} school ·{" "}
              {tuition} class · {due} due
            </p>
          </Link>
        ))}
        <section className="panel inset">
          <h2>Combined Mathematics</h2>
          <p>
            {math.reduce((sum, row) => sum + row.confident, 0)}/
            {math.reduce((sum, row) => sum + row.leaves.length, 0)} topics
            marked confident · {math.reduce((sum, row) => sum + row.due, 0)}{" "}
            reviews due
          </p>
        </section>
        {!subjects.length && (
          <p>Subjects will appear after the workspace syncs.</p>
        )}
      </div>
    </>
  );
}
function SubjectMap({ subject }: { subject: Item<"subject"> }) {
  const workspace = useWorkspace();
  const {
    items,
    allRecords,
    topics,
    lessons,
    prefs,
    edit,
    importItems,
    remove,
  } = workspace;
  const pilot = profileFor(workspace.username);

  const today = useToday();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState<Filter>("All");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const treeInput = useRef<HTMLInputElement>(null);
  const defaults = { track: "al-2028", subject: subject.id };
  const ownTopics = [...topics.byId.values()].filter(
    (topic) => topic.subject === subject.id,
  );
  const leaves = topics.under(subject.id);
  const exams = itemsOf(items, "exam")
    .filter((exam) => exam.subject === subject.id)
    .sort(
      (a, b) =>
        (a.series ?? "").localeCompare(b.series ?? "") ||
        (b.date ?? "").localeCompare(a.date ?? "") ||
        a.id.localeCompare(b.id),
    );
  const selected = params.get("exam");
  const exam =
    exams.find((entry) => entry.id === selected && !entry.archived) ??
    upcomingExams(exams, today)[0];
  const scope = new Set(exam?.topicIds);
  const lessonHistory = lessons.bySubject.get(subject.id) ?? [];
  const latest = itemsOf(items, "session")
    .filter((item) => item.subject === subject.id)
    .sort((a, b) => b.ended.localeCompare(a.ended))[0];
  const rows = useMemo(
    () =>
      new Map(
        topics.under(subject.id).map((topic) => [
          topic.id,
          {
            coverage: coverageForTopic(topic, lessons, prefs),
            learning: learningOf(topic),
            gaps: topicGaps(topic, lessons, prefs, today, exam),
          },
        ]),
      ),
    [topics, subject.id, lessons, prefs, today, exam],
  );
  const topicId =
    dialog?.kind === "topic" ? dialog.id : !dialog ? params.get("topic") : null;
  const topicEntry = topicId ? topics.byId.get(topicId) : undefined;
  const selectedTopic =
    topicEntry?.subject === subject.id ? topicEntry : undefined;
  const close = () => {
    setDialog(null);
    if (params.has("topic")) {
      const updated = new URLSearchParams(params);
      updated.delete("topic");
      setParams(updated, { replace: true });
    }
  };
  const chosen = (id: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set("exam", id);
    else next.delete("exam");
    setParams(next, { replace: true });
  };
  const showStart = () => {
    const { fresh, skipped } = starterPreview(
      subject.id,
      topics,
      makeBase().created,
    );
    setDialog({ kind: "import", rows: fresh, skipped, starter: true });
  };
  function matches(topic: Item<"topic">) {
    const row = rows.get(topic.id);
    if (!row) return false;
    const titleMatches = topics
      .breadcrumb(topic.id)
      .some((entry) =>
        entry.title.toLowerCase().includes(search.trim().toLowerCase()),
      );
    if (!titleMatches) return false;
    switch (filter) {
      case "Exam":
        return scope.has(topic.id);
      case "Gaps":
        return row.gaps.some(
          (gap) => !gap.startsWith("ahead") && gap !== "continue",
        );
      case "Revision due":
        return row.gaps.includes("review-due");
      case "Missed":
        return sources.some((source) => row.coverage[source].missed.length > 0);
      case "School backlog":
        return row.gaps.includes("school-backlog");
      case "Class backlog":
        return row.gaps.includes("tuition-backlog");
      case "Weak":
        return row.gaps.includes("weak");
      case "Not started":
      case "Confident":
        return row.learning === filter;
      default:
        return true;
    }
  }
  function renderTopic(topic: Item<"topic">, depth: number): ReactNode {
    if (topic.archived) return null;
    const children = topics.children.get(topic.id);
    if (children?.length) {
      const nested = children
        .map((child) => renderTopic(child, depth + 1))
        .filter(Boolean);
      if (
        !nested.length &&
        (filter !== "All" ||
          (search && !topic.title.toLowerCase().includes(search.toLowerCase())))
      )
        return null;
      const descendants = topics.under(topic.id);
      return (
        <details
          className="sf-branch"
          key={topic.id + expanded}
          open={expanded || Boolean(search) || filter !== "All"}
        >
          <summary>
            {topic.title}
            <small>
              {" "}
              ·{" "}
              {
                descendants.filter(
                  (entry) => rows.get(entry.id)?.learning === "Confident",
                ).length
              }
              /{descendants.length} confident
            </small>
          </summary>
          <div className="sf-branch-inner">
            <button
              className="secondary"
              onClick={() => setDialog({ kind: "topic", id: topic.id })}
            >
              Open {topic.title}
            </button>
            <button
              className="secondary"
              onClick={() => edit("topic", { ...defaults, parent: topic.id })}
            >
              Add subtopic
            </button>
            {nested}
          </div>
        </details>
      );
    }
    if (!matches(topic)) return null;
    const row = rows.get(topic.id)!;
    const statuses = [
      ...sources.map((source) => {
        const { status, missed } = row.coverage[source];
        return {
          label: sourceLabels[source],
          className: "sf-" + source,
          text:
            coverageLabels[status] +
            (missed.length && status !== "not-applicable" ? " · Missed" : ""),
        };
      }),
      { label: "Me", className: "sf-personal", text: row.learning },
      {
        label: "Exam",
        className: "sf-exam",
        text:
          !exam || exam.scopeStatus === "unknown"
            ? "Unknown"
            : !scope.has(topic.id)
              ? "Outside scope"
              : exam.scopeStatus === "confirmed"
                ? "Confirmed"
                : "Tentative",
      },
      {
        label: "Review",
        className:
          topic.schedule && topic.schedule.due < today ? "sf-overdue" : "",
        text: topic.schedule
          ? (topic.schedule.due < today
              ? "Overdue · "
              : topic.schedule.due === today
                ? "Due today · "
                : "") + topic.schedule.due
          : "Unscheduled",
      },
    ];
    return (
      <article
        key={topic.id}
        className="sf-map-row"
        data-selected={selectedTopic?.id === topic.id}
        style={{ "--sf-depth": Math.min(depth, 4) } as React.CSSProperties}
      >
        <button
          className="bare sf-topic-name"
          onClick={() => setDialog({ kind: "topic", id: topic.id })}
        >
          {topic.title}
        </button>
        {statuses.map(({ label, className, text }) => (
          <div className={className} key={label}>
            <small>{label}</small>
            <span title={label + " · " + text}>{text}</span>
          </div>
        ))}
        {row.gaps.some((gap) => gap.startsWith("ahead")) && (
          <div className="sf-map-extra">
            {row.gaps
              .filter((gap) => gap.startsWith("ahead"))
              .map((gap) => gapLabels[gap])
              .join(" · ")}
          </div>
        )}
      </article>
    );
  }
  async function readTree(file: File) {
    setError("");
    try {
      if (file.size > 10_000_000) throw new Error("Syllabus exceeds 10 MB.");
      const backup = backupSchema.parse(JSON.parse(await file.text()));
      if (
        backup.records.some(
          (item) => item.kind !== "topic" && item.kind !== "subject",
        )
      )
        throw new Error("Choose a syllabus-only backup.");
      const mapped = itemsOf(backup.records, "topic").map((topic) => {
        const result = {
          ...topic,
          subject: subject.id,
          track: "al-2028" as const,
        };
        delete result.schedule;
        delete result.revisionSeq;
        return result;
      });
      const { fresh, duplicates } = prepareImport(
        { version: 2, records: mapped },
        allRecords,
      );
      setDialog({
        kind: "import",
        rows: itemsOf(fresh, "topic"),
        skipped: duplicates ? [duplicates + " duplicate IDs"] : [],
        starter: false,
      });
    } catch (failure) {
      setError(String(failure));
    }
  }
  const rendered = pilot
    ? []
    : (topics.children.get(subject.id) ?? [])

        .map((topic) => renderTopic(topic, 0))
        .filter(Boolean);
  return (
    <>
      {pilot ? (
        <PilotMap
          subject={subject}
          exam={exam}
          exams={exams}
          choose={chosen}
          editExam={(exam) => setDialog({ kind: "exam", exam })}
          selected={selectedTopic}
          close={close}
          open={(id) => {
            const next = new URLSearchParams(params);
            next.set("topic", id);
            setParams(next);
          }}
          rows={rows}
          filter={filter === "All" ? undefined : matches}
          reset={() => setFilter("All")}
          tools={
            <select
              aria-label="Show"
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
            >
              {filters.map((f) => (
                <option key={f} value={f}>
                  {f === "Gaps" ? "Needs work" : f === "Exam" ? "In exam" : f}
                </option>
              ))}
            </select>
          }
        />
      ) : (
        <>
          <Link to="/syllabus">All subjects</Link>
          <PageHeader title={subject.title}>
            <button
              className="primary"
              onClick={() => setDialog({ kind: "lesson" })}
            >
              Update coverage
            </button>
            <button
              className="secondary"
              onClick={() => setDialog({ kind: "exam" })}
            >
              Exam scope
            </button>
            <button
              className="secondary"
              onClick={() => edit("topic", defaults)}
            >
              Add topic
            </button>
          </PageHeader>
          <div className="sf-layout">
            <section className="panel inset sf-stack">
              <h2>Coverage</h2>
              <div className="sf-fields">
                {sources.map((source) => {
                  const last = lessonHistory.find(
                    (lesson) => lesson.source === source,
                  );
                  const count = leaves.filter(
                    (topic) =>
                      rows.get(topic.id)?.coverage[source].status === "covered",
                  ).length;
                  const disabled =
                    source === "tuition" &&
                    prefs.tuitionEnabled[subject.id] === false;
                  return (
                    <div key={source} className={"sf-" + source}>
                      <strong>{sourceLabels[source]}</strong>
                      <p>
                        {disabled
                          ? "Not applicable"
                          : !last
                            ? "Coverage unknown"
                            : count + "/" + leaves.length + " tracked topics"}
                      </p>
                      {last && !disabled && (
                        <small>
                          Last lesson {last.date} ·{" "}
                          {topics.byId.get(last.topicIds.at(-1) ?? "")?.title ??
                            "Topic unavailable"}
                        </small>
                      )}
                    </div>
                  );
                })}
                <div className="sf-personal">
                  <strong>Personal</strong>
                  <p>
                    {
                      leaves.filter(
                        (topic) => rows.get(topic.id)?.learning === "Confident",
                      ).length
                    }
                    /{leaves.length} marked confident
                  </p>
                  {latest && (
                    <small>
                      Last focus {latest.started.slice(0, 10)} ·{" "}
                      {formatDuration(latest.seconds)}
                      {latest.topic &&
                        " · " +
                          (topics.byId.get(latest.topic)?.title ??
                            "Topic unavailable")}
                    </small>
                  )}
                </div>
              </div>
            </section>
            <section className="panel inset sf-stack">
              <label>
                Selected exam
                <select
                  value={exam?.id ?? ""}
                  onChange={(event) => chosen(event.target.value)}
                >
                  <option value="">Next upcoming exam</option>
                  {exams
                    .filter((entry) => !entry.archived)
                    .map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.title}
                        {entry.date && " · " + entry.date}
                      </option>
                    ))}
                </select>
              </label>
              {exam ? (
                <>
                  <ExamSummary exam={exam} topics={topics} today={today} />
                  <button
                    className="secondary"
                    onClick={() => setDialog({ kind: "exam", exam })}
                  >
                    Edit exam scope
                  </button>
                </>
              ) : (
                <p>No upcoming exam recorded.</p>
              )}
            </section>
          </div>
          <div className="contents">
            {" "}
            <section className="panel inset sf-stack mapPanel">
              <h2>Syllabus map</h2>
              <div className="actions">
                <label>
                  Search topics
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
                <label>
                  Show
                  <select
                    value={filter}
                    onChange={(event) =>
                      setFilter(event.target.value as Filter)
                    }
                  >
                    {filters.map((entry) => (
                      <option key={entry}>{entry}</option>
                    ))}
                  </select>
                </label>
                <button
                  className="secondary"
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? "Collapse chapters" : "Expand chapters"}
                </button>
              </div>
              <div className="sf-map">
                {rendered.length ? (
                  rendered
                ) : (
                  <p>
                    {ownTopics.length
                      ? "No topics match this view."
                      : "Add your first topic or load an editable outline."}
                  </p>
                )}
              </div>
              {!ownTopics.length && (
                <button className="secondary" onClick={showStart}>
                  Load starter outline
                </button>
              )}
            </section>
            {selectedTopic && (
              <TopicDetail
                key={selectedTopic.id}
                topic={selectedTopic}
                close={close}
              />
            )}
          </div>
        </>
      )}
      <details
        className="panel inset sf-stack"
        open={params.has("context") || undefined}
      >
        <summary>More subject records and syllabus tools</summary>
        {pilot && (
          <details>
            <summary>Edit curriculum groups</summary>
            {ownTopics
              .filter((t) => !t.archived && topics.children.has(t.id))
              .map((t) => (
                <p key={t.id}>
                  <button
                    className="bare"
                    onClick={() => {
                      const next = new URLSearchParams(params);
                      next.set("topic", t.id);
                      setParams(next);
                    }}
                  >
                    {topics
                      .breadcrumb(t.id)
                      .map((i) => i.title)
                      .join(" › ")}
                  </button>
                </p>
              ))}
          </details>
        )}
        <h3>Lesson history</h3>
        {!lessonHistory.length && <p>No lessons recorded.</p>}
        {lessonHistory.map((lesson) => (
          <details key={lesson.id}>
            <summary>
              {lesson.date} · {sourceLabels[lesson.source]} ·{" "}
              {lesson.attendance} · {lesson.topicIds.length} topics
            </summary>
            {lesson.topicIds.map((id) => (
              <p key={id}>
                {topics.byId.get(id)?.title ?? id}
                {topics.byId.get(id)?.archived && " (archived)"}
                {lesson.caughtUpTopicIds.includes(id) && " · Caught up"}
              </p>
            ))}
            {lesson.notes && <p>{lesson.notes}</p>}
            <div className="actions">
              <button
                className="secondary"
                onClick={() => setDialog({ kind: "lesson", lesson })}
              >
                Edit lesson
              </button>
              <button
                className="secondary"
                onClick={() => {
                  if (confirm("Delete this lesson and its attendance record?"))
                    void remove([lesson.id]).catch((failure) =>
                      setError(String(failure)),
                    );
                }}
              >
                Delete lesson
              </button>
            </div>
          </details>
        ))}
        <h3>Exam history</h3>
        {!exams.length && <p>No exams recorded.</p>}
        {exams.map((entry) => (
          <details key={entry.id}>
            <summary>
              {entry.series && entry.series + " · "}
              {entry.title}
              {entry.archived && " · Archived"}
            </summary>
            <ExamSummary exam={entry} topics={topics} today={today} />
            <button
              className="secondary"
              onClick={() => setDialog({ kind: "exam", exam: entry })}
            >
              Edit {entry.title}
            </button>
          </details>
        ))}
        <h3>Subject notes, mistakes, and assessments</h3>
        <ContextRecords subject={subject.id} />
        <h3>Syllabus tools</h3>
        <div className="actions">
          <button className="secondary" onClick={showStart}>
            Preview starter outline
          </button>
          <button
            className="secondary"
            onClick={() => treeInput.current?.click()}
          >
            Import tree
          </button>
          <input
            ref={treeInput}
            hidden
            type="file"
            accept=".json,application/json"
            aria-label="Import syllabus tree"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void readTree(file);
            }}
          />
          <button
            className="secondary"
            onClick={() =>
              download(
                subject.title + "-syllabus.json",
                JSON.stringify(
                  {
                    version: 2,
                    records: [
                      subject,
                      ...ownTopics.map((topic) => {
                        const entry = { ...topic };
                        delete entry.schedule;
                        delete entry.revisionSeq;
                        return entry;
                      }),
                    ],
                  },
                  null,
                  2,
                ),
              )
            }
          >
            Export tree
          </button>
        </div>
        {ownTopics.some((topic) => topic.archived) && (
          <details>
            <summary>Archived topics</summary>
            {ownTopics
              .filter((topic) => topic.archived)
              .map((topic) => (
                <p key={topic.id}>
                  <button
                    className="secondary"
                    onClick={() =>
                      pilot
                        ? setParams(
                            new URLSearchParams({
                              ...Object.fromEntries(params),
                              topic: topic.id,
                            }),
                          )
                        : setDialog({ kind: "topic", id: topic.id })
                    }
                  >
                    {topic.title}
                  </button>
                </p>
              ))}
          </details>
        )}
      </details>
      {error && <p role="alert">{error}</p>}
      {dialog?.kind === "lesson" && (
        <CoverageForm subject={subject} lesson={dialog.lesson} close={close} />
      )}
      {dialog?.kind === "exam" && (
        <ExamForm
          subject={subject}
          exam={dialog.exam}
          close={close}
          saved={chosen}
        />
      )}

      {dialog?.kind === "import" && (
        <StudyDialog
          title={
            dialog.starter
              ? "Starter outline preview"
              : "Syllabus import preview"
          }
          close={close}
          busy={busy}
        >
          {dialog.starter && (
            <>
              <p>
                Editable 2017-based outline with suggested subdivisions. Check
                exact coverage with your teachers.
              </p>
              <details>
                <summary>Curriculum sources</summary>
                <ul>
                  {curriculumSources.map(([name, url]) => (
                    <li key={url}>
                      <a href={url} target="_blank" rel="noreferrer">
                        {name}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            </>
          )}
          <p>
            {dialog.rows.length} new entries
            {dialog.skipped.length > 0 &&
              " · Skipped: " + dialog.skipped.join(", ")}
          </p>
          <ul className="sf-checklist">
            {dialog.rows.map((topic) => (
              <li key={topic.id}>{topic.title}</li>
            ))}
          </ul>
          {error && <p role="alert">{error}</p>}
          <footer>
            <button
              className="primary"
              disabled={busy || !dialog.rows.length}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await importItems(dialog.rows);
                  close();
                } catch (failure) {
                  setError(String(failure));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Confirm outline import
            </button>
          </footer>
        </StudyDialog>
      )}
    </>
  );
}
