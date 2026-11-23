import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowUpRight,
  Atom,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  Plus,
  Upload,
  Timer,
  Trash2,
} from "lucide-react";
import {
  attemptStats,
  combinedMath,
  dayKey,
  formatDuration,
  percentage,
  syllabusProgress,
  totalSeconds,
} from "./calculations";
import {
  backupSchema,
  itemsOf,
  prepareImport,
  tracks,
  type Item,
} from "./domain";
import { Empty, PageHeader } from "./dashboard";
import { trackFor, useWorkspace } from "./workspace";
import { useTimer } from "./timer";
import { download } from "./records";

export function Academic() {
  const params = useParams(),
    track = trackFor(params.track),
    ai = track === "ai-olympiads";
  const { items, edit } = useWorkspace();
  const subjects = itemsOf(items, "subject").filter((x) => x.track === track);
  const subject = subjects.find((x) => x.id === params.subject);
  const relevant = items.filter(
    (x) => x.track === track && (!subject || x.subject === subject.id),
  );
  const sessions = itemsOf(relevant, "session"),
    topics = itemsOf(relevant, "topic"),
    progress = syllabusProgress(topics);
  const attempts = attemptStats(itemsOf(relevant, "attempt"));
  const values = [
    ["Focus time", formatDuration(totalSeconds(sessions))],
    ["Syllabus completion", progress.complete + " / " + progress.total],
    ai
      ? ["Problems solved", attempts.solved + " / " + attempts.attempted]
      : subject
        ? [
            "Strong topics",
            String(topics.filter((x) => x.mastery === "Strong").length),
          ]
        : ["Combined Mathematics", formatDuration(combinedMath(sessions))],
  ];
  return (
    <>
      <PageHeader
        eyebrow={
          ai ? "COMPETITION PREPARATION" : "PHYSICAL SCIENCE · TOP 50 GOAL"
        }
        title={subject?.title ?? tracks[track]}
        description={
          subject
            ? tracks[track]
            : "Track your syllabus, practice, and academic progress."
        }
      >
        {subject ? (
          <>
            <Link to={"/track/" + track} className="secondary">
              All subjects
            </Link>
            <button
              className="secondary"
              onClick={() => edit("subject", undefined, subject)}
            >
              Rename
            </button>
            <button
              className="primary"
              onClick={() => edit("topic", { track, subject: subject.id })}
            >
              <Plus size={16} /> Add topic
            </button>
          </>
        ) : (
          <>
            {ai && (
              <Link to="/problems" className="secondary">
                <Code2 size={16} /> Problem tracker
              </Link>
            )}
            <button
              className="primary"
              onClick={() => edit("subject", { track })}
            >
              <Plus size={16} /> Add {ai ? "category" : "subject"}
            </button>
          </>
        )}
      </PageHeader>
      <div className="three-grid">
        {values.map(([name, value]) => (
          <div className="panel stat" key={name}>
            <small>{name}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {subject ? (
        <Syllabus key={subject.id} subject={subject} topics={topics} />
      ) : (
        <div className="subject-grid">
          {subjects.map((s) => {
            const p = syllabusProgress(
              topics.filter((t) => t.subject === s.id),
            );
            const Icon = ai ? Atom : BookOpen;
            return (
              <Link
                to={"/track/" + track + "/" + s.id}
                className="panel subject-tile"
                key={s.id}
              >
                <div className="section-head">
                  <span className="track-icon">
                    <Icon size={19} />
                  </span>
                  <ArrowUpRight size={17} />
                </div>
                <h2>{s.title}</h2>
                <p>
                  {p.complete} of {p.total} topics completed ·{" "}
                  {formatDuration(
                    totalSeconds(sessions.filter((x) => x.subject === s.id)),
                  )}
                </p>
                <div className="progress">
                  <i
                    style={{
                      width: (p.total ? (p.complete / p.total) * 100 : 0) + "%",
                    }}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}
      <div className="dashboard-grid">
        {[
          {
            title: "Revision priorities",
            route: "/mistakes",
            rows: topics
              .filter(
                (x) => x.status === "Revision needed" || x.mastery === "Weak",
              )
              .map((x) => x.title),
          },
          {
            title: ai ? "Mock assessments" : "Assessment history",
            route: "/assessments",
            rows: itemsOf(relevant, "assessment")
              .sort((a, b) => b.date.localeCompare(a.date))
              .map(
                (x) => x.title + " · " + percentage(x.score, x.maximum) + "%",
              ),
          },
          {
            title: "Upcoming events",
            route: "/events",
            rows: itemsOf(relevant, "event")
              .filter((x) => x.date >= dayKey())
              .map((x) => x.date + " · " + x.title),
          },
          {
            title: "Pending tasks",
            route: "/tasks",
            rows: itemsOf(relevant, "task")
              .filter((x) => !x.completed)
              .map((x) => x.title),
          },
          {
            title: "Mistake bank",
            route: "/mistakes",
            rows: itemsOf(relevant, "mistake").map((x) => x.title),
          },
          {
            title: "Notes",
            route: "/notes",
            rows: itemsOf(relevant, "note").map((x) => x.title),
          },
        ].map(({ title, route, rows }) => (
          <section className="panel inset" key={title}>
            <div className="section-head">
              <h2>{title}</h2>
              <Link to={route} className="icon-button" aria-label={title}>
                <ArrowUpRight size={17} />
              </Link>
            </div>
            {rows.length ? (
              rows.slice(0, 5).map((row, i) => (
                <div className="mini-row" key={i}>
                  {row}
                </div>
              ))
            ) : (
              <Empty text="No entries yet." />
            )}
          </section>
        ))}
      </div>
    </>
  );
}
function Syllabus({
  subject,
  topics,
}: {
  subject: Item<"subject">;
  topics: Item<"topic">[];
}) {
  const { items, edit, remove, importItems } = useWorkspace();
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{
    fresh: Item[];
    duplicates: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const [closed, setClosed] = useState<string[]>([]),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState(""),
    [error, setError] = useState("");
  const defaults = { track: subject.track, subject: subject.id };
  const sessions = itemsOf(items, "session");
  const children = (id?: string) =>
    topics
      .filter((x) => x.parent === id)
      .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  const descendantIds = (id: string): string[] => [
    id,
    ...children(id).flatMap((x) => descendantIds(x.id)),
  ];
  const matches = (x: Item<"topic">) =>
    x.title.toLowerCase().includes(search.toLowerCase()) &&
    (!filter || x.status === filter);
  function row(topic: Item<"topic">, depth: number): React.ReactNode {
    const kids = children(topic.id),
      expanded = !closed.includes(topic.id);
    return (
      <div key={topic.id}>
        <div
          className="tree-row"
          style={{ paddingInlineStart: Math.min(depth, 6) * 15 }}
        >
          {kids.length ? (
            <button
              className="icon-button"
              aria-expanded={expanded}
              aria-label={"Toggle " + topic.title}
              onClick={() =>
                setClosed((old) =>
                  expanded
                    ? [...old, topic.id]
                    : old.filter((x) => x !== topic.id),
                )
              }
            >
              {expanded ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronRight size={16} />
              )}
            </button>
          ) : (
            <span className="tree-dot" />
          )}
          <div className="row-main">
            <button
              className="bare"
              onClick={() => edit("topic", undefined, topic)}
            >
              {topic.title}
            </button>
            <small>
              {topic.status} · {topic.mastery} ·{" "}
              {formatDuration(
                totalSeconds(sessions.filter((s) => s.topic === topic.id)),
              )}
            </small>
          </div>
          <div className="row-actions">
            <button
              className="icon-button"
              aria-label={"Add child to " + topic.title}
              onClick={() => edit("topic", { ...defaults, parent: topic.id })}
            >
              <Plus size={15} />
            </button>
            <button
              className="icon-button"
              aria-label={"Focus on " + topic.title}
              onClick={() => {
                useTimer.getState().setConfig({
                  ...defaults,
                  topic: topic.id,
                  task: undefined,
                  block: undefined,
                });
                void navigate("/timer");
              }}
            >
              <Timer size={15} />
            </button>
            <details>
              <summary aria-label="Topic actions">···</summary>
              <div className="popover">
                <button
                  onClick={() =>
                    edit("note", {
                      ...defaults,
                      topic: topic.id,
                      title: topic.title,
                    })
                  }
                >
                  Add note
                </button>
                <button
                  onClick={() =>
                    edit("task", {
                      ...defaults,
                      topic: topic.id,
                      title: "Revise " + topic.title,
                    })
                  }
                >
                  Schedule revision
                </button>
                <button
                  onClick={() => {
                    if (
                      confirm("Delete this topic and all of its child topics?")
                    )
                      void remove(descendantIds(topic.id)).catch((e) =>
                        setError(String(e)),
                      );
                  }}
                >
                  <Trash2 size={14} /> Delete topic
                </button>
              </div>
            </details>
          </div>
        </div>
        {expanded && !search && !filter && kids.map((x) => row(x, depth + 1))}
      </div>
    );
  }
  return (
    <section className="panel inset">
      <div className="section-head">
        <div>
          <h2>Syllabus</h2>
          <p>Build your study tree from units to individual topics.</p>
        </div>
        <div className="actions">
          <button
            className="secondary compact"
            onClick={() =>
              download(
                "studyforge-syllabus.json",
                JSON.stringify(
                  { version: 1, records: [subject, ...topics] },
                  null,
                  2,
                ),
              )
            }
          >
            <Download size={14} /> Export tree
          </button>
          <button
            className="secondary compact"
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={14} /> Import tree
          </button>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              setError("");
              setPreview(null);
              if (!file) return;
              try {
                if (file.size > 10_000_000)
                  throw new Error("Syllabus exceeds 10 MB.");
                const backup = backupSchema.parse(
                  JSON.parse(await file.text()),
                );
                if (
                  backup.records.some(
                    (x) => x.kind !== "topic" && x.kind !== "subject",
                  )
                )
                  throw new Error("Choose a syllabus-only backup.");
                setPreview(
                  prepareImport(
                    {
                      version: 1,
                      records: itemsOf(backup.records, "topic").map((x) => ({
                        ...x,
                        subject: subject.id,
                        track: subject.track,
                      })),
                    },
                    items,
                  ),
                );
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              }
            }}
          />
        </div>
      </div>
      {preview && (
        <div className="recovery">
          <p>
            {preview.fresh.length} new topics · {preview.duplicates} duplicates
            skipped
          </p>
          <button
            className="primary"
            disabled={busy || !preview.fresh.length}
            onClick={async () => {
              setBusy(true);
              try {
                await importItems(preview.fresh);
                setPreview(null);
              } catch (e) {
                setError(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Import topics
          </button>{" "}
          <button
            className="secondary"
            disabled={busy}
            onClick={() => setPreview(null)}
          >
            Cancel
          </button>
        </div>
      )}
      <div className="toolbar">
        <input
          aria-label="Search syllabus"
          placeholder="Search topics…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Filter status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Any status</option>
          {[
            "Not started",
            "Learning",
            "Practicing",
            "Revision needed",
            "Completed",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      {topics.length ? (
        (search || filter ? topics.filter(matches) : children()).map((x) =>
          row(x, 0),
        )
      ) : (
        <Empty
          icon={BookOpen}
          text="Add a chapter or topic to start building your syllabus."
        />
      )}
    </section>
  );
}
