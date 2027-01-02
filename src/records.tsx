import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Download,
  FileText,
  Pencil,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import Markdown from "react-markdown";
import {
  dayKey,
  formatDuration,
  shiftDay,
  weekStart,
  totalSeconds,
  percentage,
  attemptStats,
  goalProgress,
  nextReview,
} from "./calculations";
import {
  itemsOf,
  makeBase,
  tracks,
  type Item,
  type Kind,
  type Track,
} from "./domain";
import { AssessmentChart, Empty, PageHeader } from "./dashboard";
import { labels } from "./editor";
import { useWorkspace } from "./workspace";
import { sessionDeleteWarning, sessionReviewHistoryRoute } from "./session-editor";

export const catalog = {
  task: ["Tasks", "Capture what needs your attention."],
  block: ["Planner", "Make space for the work that matters."],
  event: ["Exams & events", "Keep upcoming tests and competitions in sight."],
  session: ["Study history", "Every saved focus session in one place."],
  assessment: ["Assessments", "Track your results across repeated attempts."],
  problem: [
    "Problem tracker",
    "Practice, log attempts, and revisit hard problems.",
  ],
  mistake: ["Mistake bank", "Turn mistakes into independent retests."],
  note: ["Notes", "Keep formulas, explanations, and worked solutions."],
  deck: ["Flashcards", "Practice active recall with spaced repetition."],
  goal: ["Goals", "Set targets and measure them against your records."],
} as const;
type CatalogKind = keyof typeof catalog;
export function download(
  name: string,
  content: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(name: string, rows: unknown[][]) {
  download(
    name,
    rows
      .map((row) =>
        row
          .map((value) => {
            let s = String(value ?? "");
            if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n"),
    "text/csv",
  );
}
export function Records({ kind }: { kind: CatalogKind }) {
  const { useTimer } = useWorkspace();
  const { items, edit, remove, save } = useWorkspace();
  const navigate = useNavigate();
  const [subject, setSubject] = useState(""),
    [priority, setPriority] = useState(""),
    [search, setSearch] = useState(""),
    [scope, setScope] = useState("All"),
    [date, setDate] = useState(dayKey),
    [page, setPage] = useState(1),
    [error, setError] = useState("");
  const [title, description] = catalog[kind];
  const sessions = itemsOf(items, "session"),
    attempts = itemsOf(items, "attempt"),
    today = dayKey();
  const from =
    scope === "Week"
      ? weekStart(date)
      : scope === "Month"
        ? date.slice(0, 7) + "-01"
        : date;
  const to =
    scope === "Week"
      ? shiftDay(from, 6)
      : scope === "Month"
        ? shiftDay(
            new Date(
              Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 1),
            )
              .toISOString()
              .slice(0, 10),
            -1,
          )
        : date;
  const stats = attemptStats(
    attempts.filter((x) => !subject || x.subject === subject),
  );
  const rows = itemsOf(items, kind)
    .filter((x) => {
      if (subject && x.subject !== subject) return false;
      if (
        search &&
        !(
          ("title" in x ? x.title : "") +
          " " +
          ("content" in x ? x.content : "") +
          " " +
          ("description" in x ? (x.description ?? "") : "")
        )
          .toLowerCase()
          .includes(search.toLowerCase())
      )
        return false;
      if (x.kind === "task")
        return (
          (!priority || x.priority === priority) &&
          (scope === "All" ||
            (scope === "Completed"
              ? !!x.completed
              : !x.completed &&
                !!x.date &&
                (scope === "Today"
                  ? x.date === today
                  : scope === "Overdue"
                    ? x.date < today
                    : x.date > today)))
        );
      if (x.kind === "session")
        return (
          scope === "All" ||
          (dayKey(new Date(x.started)) <= to &&
            dayKey(new Date(new Date(x.ended).getTime() - 1)) >= from)
        );
      if (x.kind === "block") return x.date >= from && x.date <= to;
      if (x.kind === "problem" && scope === "Due")
        return !!x.date && x.date <= today;
      if (x.kind === "problem" && scope === "Unresolved")
        return (
          !attempts.some((a) => a.problem === x.id && a.outcome === "Solved") &&
          x.status !== "Solved"
        );
      return true;
    })
    .sort((a, b) =>
      kind === "block" && a.kind === "block" && b.kind === "block"
        ? (a.date + a.time).localeCompare(b.date + b.time)
        : Number("pinned" in b && b.pinned) -
            Number("pinned" in a && a.pinned) ||
          b.created.localeCompare(a.created) ||
          b.id.localeCompare(a.id),
    );
  const execute = (op: Promise<void>) => {
    setError("");
    void op.catch((e) => setError(String(e)));
  };
  const context = (x: Item) => ({
    track: x.track,
    subject: "subject" in x ? x.subject : undefined,
    topic: "topic" in x ? x.topic : undefined,
  });
  const name = (x: Item) =>
    "title" in x
      ? x.title
      : (itemsOf(items, "subject").find(
          (s) => "subject" in x && s.id === x.subject,
        )?.title ?? tracks[x.track]);
  const action = (label: string, callback: () => void) => (
    <button type="button" className="secondary compact" onClick={callback}>
      {label}
    </button>
  );
  const deleteRecord = (item: Item<CatalogKind>) => {
    if (item.kind === "session" && item.reviewId) {
      setError("Review-linked sessions must be changed through their topic review history.");
      return;
    }
    const links: Partial<Record<Kind, string>> = {
      problem: "problem",
      mistake: "mistake",
      deck: "deck",
    };
    const key = links[item.kind];
    const children = key
      ? items.filter(
          (x) =>
            Object.hasOwn(x, key) &&
            (x as unknown as Record<string, unknown>)[key] === item.id,
        )
      : [];
    const cards = new Set(
      children.filter((x) => x.kind === "card").map((x) => x.id),
    );
    const ids = [
      item.id,
      ...children.map((x) => x.id),
      ...itemsOf(items, "review")
        .filter((r) => cards.has(r.card))
        .map((x) => x.id),
    ];
    const message = item.kind === "session"
      ? sessionDeleteWarning(item)
      : "Delete this " + labels[item.kind] +
        (ids.length > 1 ? " and its linked history" : "") + "?";
    if (message && confirm(message))
      execute(remove(ids));
  };
  const scopes =
    kind === "task"
      ? ["All", "Today", "Upcoming", "Overdue", "Completed"]
      : kind === "block"
        ? ["Day", "Week"]
        : kind === "session"
          ? ["All", "Day", "Week", "Month"]
          : kind === "problem"
            ? ["All", "Unresolved", "Due"]
            : [];
  function details(x: Item) {
    switch (x.kind) {
      case "session":
        return (
          dayKey(new Date(x.started)) +
          " · " +
          formatDuration(x.seconds) +
          " · " +
          x.mode
        );
      case "task":
        return (
          (x.completed ? "Completed" : x.priority + " priority") +
          (x.date ? " · " + x.date : "")
        );
      case "block":
        return (
          x.date +
          " · " +
          x.time +
          " · " +
          x.minutes +
          "m planned · " +
          formatDuration(
            totalSeconds(sessions.filter((s) => s.block === x.id)),
          ) +
          " actual"
        );
      case "event": {
        const days = Math.round(
          (Date.parse(x.date) - Date.parse(today)) / 86400000,
        );
        return (
          x.date +
          (x.time ? " · " + x.time : "") +
          " · " +
          (days === 0
            ? "Today"
            : days > 0
              ? days + " days away"
              : Math.abs(days) + " days ago")
        );
      }
      case "assessment":
        return (
          x.date +
          " · " +
          x.score +
          "/" +
          x.maximum +
          " · " +
          percentage(x.score, x.maximum) +
          "%"
        );
      case "problem": {
        const all = attempts
          .filter((a) => a.problem === x.id)
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              b.created.localeCompare(a.created) ||
              b.id.localeCompare(a.id),
          );
        return (
          x.difficulty +
          " · " +
          (all[0]?.outcome ?? x.status) +
          " · " +
          all.length +
          " attempts · " +
          all.reduce((a, b) => a + b.minutes, 0) +
          "m" +
          (x.date ? " · Review " + x.date : "")
        );
      }
      case "mistake": {
        const all = itemsOf(items, "retest")
          .filter((a) => a.mistake === x.id)
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              b.created.localeCompare(a.created) ||
              b.id.localeCompare(a.id),
          );
        return (
          x.category +
          " · " +
          (all[0]?.outcome === "Solved independently"
            ? "Resolved"
            : x.date
              ? "Retest " + x.date
              : "Open") +
          " · " +
          all.length +
          " retests"
        );
      }
      case "note":
        return x.pinned ? "Pinned · Markdown" : "Markdown";
      case "deck":
        return (
          itemsOf(items, "card").filter((c) => c.deck === x.id).length +
          " cards"
        );
      case "goal":
        return goalProgress(x, items) + " / " + x.target + " · " + x.metric;
      default:
        return tracks[x.track];
    }
  }
  const totalPages = Math.max(1, Math.ceil(rows.length / 25));
  const currentPage = Math.min(page, totalPages);
  return (
    <>
      <PageHeader title={title} description={description}>
        {kind === "session" && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              csv("study-sessions.csv", [
                [
                  "Started",
                  "Ended",
                  "Track",
                  "Subject",
                  "Seconds",
                  "Paused",
                  "Mode",
                  "Rating",
                  "Notes",
                ],
                ...rows
                  .filter((x) => x.kind === "session")
                  .map((x) => [
                    x.started,
                    x.ended,
                    x.track,
                    name(x),
                    x.seconds,
                    x.paused,
                    x.mode,
                    x.rating,
                    x.notes,
                  ]),
              ])
            }
          >
            <Download size={16} /> CSV
          </button>
        )}
        {kind === "assessment" && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              csv("study-assessments.csv", [
                ["Title", "Date", "Track", "Score", "Maximum", "Percentage"],
                ...rows
                  .filter((x) => x.kind === "assessment")
                  .map((x) => [
                    x.title,
                    x.date,
                    x.track,
                    x.score,
                    x.maximum,
                    percentage(x.score, x.maximum),
                  ]),
              ])
            }
          >
            <Download size={16} /> CSV
          </button>
        )}
        <button
          type="button"
          className="primary"
          onClick={() =>
            edit(kind, {
              track: "al-2028",
              ...(subject ? { subject } : {}),
              ...(kind === "block" || kind === "session" ? { date } : {}),
            })
          }
        >
          <Plus size={16} />{" "}
          {kind === "session" ? "Manual entry" : "Add " + labels[kind]}
        </button>
      </PageHeader>
      {kind === "problem" && (
        <div className="three-grid">
          {[
            ["Problems attempted", stats.attempted],
            ["Unique problems solved", stats.solved],
            ["Attempt success rate", stats.rate + "%"],
          ].map(([label, value]) => (
            <section className="panel stat" key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </section>
          ))}
        </div>
      )}
      {kind === "assessment" && (
        <section className="panel inset">
          <div className="section-head">
            <h2>Score trend</h2>
          </div>
          <AssessmentChart
            assessments={rows.filter((x) => x.kind === "assessment")}
          />
        </section>
      )}
      <section className="panel inset">
        <div className="toolbar">
          <input
            placeholder={"Search " + title.toLowerCase() + "…"}
            aria-label="Search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <select
            aria-label="Subject filter"
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All subjects</option>
            {itemsOf(items, "subject").map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          {scopes.length > 0 && (
            <select
              aria-label="View"
              value={kind === "block" && scope === "All" ? "Day" : scope}
              onChange={(e) => {
                setScope(e.target.value);
                setPage(1);
              }}
            >
              {scopes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
          {kind === "task" && (
            <select
              aria-label="Priority filter"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any priority</option>
              {["High", "Normal", "Low"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
          {(kind === "block" || (kind === "session" && scope !== "All")) && (
            <input
              type="date"
              aria-label="Selected date"
              value={date}
              onChange={(e) => {
                if (e.target.value) {
                  setDate(e.target.value);
                  setPage(1);
                }
              }}
            />
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {rows.length === 0 ? (
          <Empty
            icon={FileText}
            text={"No " + title.toLowerCase() + " to show."}
          />
        ) : (
          rows.slice((currentPage - 1) * 25, currentPage * 25).map((x) => (
            <div key={x.id} className="record">
              <div className="record-row">
                <div className="row-main">
                  <strong>{name(x)}</strong>
                  <small>
                    {tracks[x.track]} · {details(x)}
                  </small>
                </div>
                <div className="row-actions">
                  {x.kind === "task" && (
                    <button
                      type="button"
                      aria-label={x.completed ? "Reopen task" : "Complete task"}
                      className="icon-button"
                      onClick={() =>
                        execute(
                          save({
                            ...x,
                            completed: x.completed
                              ? undefined
                              : new Date().toISOString(),
                          }),
                        )
                      }
                    >
                      <Check size={17} />
                    </button>
                  )}
                  {x.kind === "block" && (
                    <button
                      type="button"
                      className="secondary compact"
                      onClick={() => {
                        useTimer.getState().setConfig({
                          ...context(x),
                          subject:
                            x.subject ??
                            itemsOf(items, "subject").find(
                              (s) => s.track === x.track,
                            )?.id ??
                            "",
                          task: x.task,
                          block: x.id,
                          mode: "Countdown",
                          focus: x.minutes,
                        });
                        void navigate("/timer");
                      }}
                    >
                      <Play size={15} /> Start
                    </button>
                  )}
                  {x.kind === "problem" && (
                    <>
                      {action("Log attempt", () =>
                        edit("attempt", { ...context(x), problem: x.id }),
                      )}
                      {action("Review task", () =>
                        edit("task", {
                          ...context(x),
                          title: "Revisit " + x.title,
                          date: x.date ?? today,
                        }),
                      )}
                    </>
                  )}
                  {x.kind === "mistake" && (
                    <>
                      {action("Record retest", () =>
                        edit("retest", { ...context(x), mistake: x.id }),
                      )}
                      {action("Retest task", () =>
                        edit("task", {
                          ...context(x),
                          title: "Retest " + x.title,
                          date: x.date ?? today,
                        }),
                      )}
                    </>
                  )}
                  {x.kind === "deck" && (
                    <>
                      {action("Add card", () =>
                        edit("card", { ...context(x), deck: x.id }),
                      )}
                      {action(
                        "Open deck",
                        () => void navigate("/flashcards/" + x.id),
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={"Edit " + labels[x.kind]}
                    onClick={() => edit(x.kind, undefined, x)}
                  >
                    <Pencil size={16} />
                  </button>
                  {x.kind === "session" && x.reviewId ? (
                    <button
                      type="button"
                      className="secondary compact"
                      onClick={() => navigate(sessionReviewHistoryRoute(x) ?? "/syllabus")}
                    >
                      Open topic review history
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={"Delete " + labels[x.kind]}
                      onClick={() => deleteRecord(x)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
              {x.kind === "note" && x.content && (
                <div className="markdown">
                  <Markdown disallowedElements={["img"]}>{x.content}</Markdown>
                </div>
              )}
              {x.kind === "goal" && (
                <div className="progress">
                  <i
                    style={{
                      width:
                        Math.min(
                          100,
                          (goalProgress(x, items) / x.target) * 100,
                        ) + "%",
                    }}
                  />
                </div>
              )}
              {x.kind === "problem" &&
                attempts.some((a) => a.problem === x.id) && (
                  <details className="record-details">
                    <summary>Attempt history</summary>
                    {attempts
                      .filter((a) => a.problem === x.id)
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((a) => (
                        <div className="mini-row split" key={a.id}>
                          {a.date} · {a.outcome} · {a.minutes}m{" "}
                          {a.notes && "· " + a.notes}
                          <button
                            className="icon-button"
                            aria-label="Edit attempt"
                            onClick={() => edit("attempt", undefined, a)}
                          >
                            <Pencil size={14} />
                          </button>
                        </div>
                      ))}
                  </details>
                )}
              {x.kind === "mistake" &&
                itemsOf(items, "retest").some((a) => a.mistake === x.id) && (
                  <details className="record-details">
                    <summary>Retest history</summary>
                    {itemsOf(items, "retest")
                      .filter((a) => a.mistake === x.id)
                      .map((a) => (
                        <div className="mini-row split" key={a.id}>
                          {a.date} · {a.outcome}
                          <button
                            className="icon-button"
                            aria-label="Edit retest"
                            onClick={() => edit("retest", undefined, a)}
                          >
                            <Pencil size={14} />
                          </button>
                        </div>
                      ))}
                  </details>
                )}
            </div>
          ))
        )}
        {rows.length > 25 && (
          <div className="toolbar">
            <button
              type="button"
              className="secondary"
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
            >
              Previous
            </button>
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              className="secondary"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </>
  );
}
export function Deck({ id }: { id: string }) {
  const { items, edit, save, remove } = useWorkspace();
  const [review, setReview] = useState(false),
    [flipped, setFlipped] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const deck = itemsOf(items, "deck").find((x) => x.id === id);
  const cards = itemsOf(items, "card").filter((x) => x.deck === id);
  const reviews = itemsOf(items, "review").sort(
    (a, b) => b.created.localeCompare(a.created) || b.id.localeCompare(a.id),
  );
  const previous = (id: string) => reviews.find((x) => x.card === id);
  const due = cards.filter((x) => (previous(x.id)?.due ?? "") <= dayKey());
  const card = due[0];
  async function grade(value: number) {
    if (!card || busy) return;
    setBusy(true);
    try {
      await save({
        ...makeBase(),
        kind: "review",
        track: card.track,
        subject: card.subject,
        topic: card.topic,
        card: card.id,
        ...nextReview(previous(card.id), value, dayKey()),
      });
      setFlipped(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  if (!deck) return <Empty text="This deck could not be found." />;
  return (
    <>
      <PageHeader
        eyebrow="FLASHCARDS"
        title={deck.title}
        description={due.length + " due · " + cards.length + " total"}
      >
        <button
          type="button"
          className="secondary"
          onClick={() =>
            edit("card", {
              deck: id,
              track: deck.track,
              subject: deck.subject,
              topic: deck.topic,
            })
          }
        >
          <Plus size={16} /> Add flashcard
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            setReview(!review);
            setFlipped(false);
          }}
        >
          {review ? "Show cards" : "Review due cards"}
        </button>
      </PageHeader>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {review ? (
        <section className="panel inset flashcard">
          {card ? (
            <>
              <small>{flipped ? "ANSWER" : "PROMPT"}</small>
              <h2>{flipped ? card.back : card.front}</h2>
              {flipped ? (
                <div className="actions centered">
                  {[
                    [0, "Again"],
                    [3, "Hard"],
                    [4, "Good"],
                    [5, "Easy"],
                  ].map(([n, label]) => (
                    <button
                      type="button"
                      disabled={busy}
                      key={n}
                      className="secondary"
                      onClick={() => void grade(Number(n))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  className="primary"
                  onClick={() => setFlipped(true)}
                >
                  Flip card
                </button>
              )}
            </>
          ) : (
            <Empty text="You're caught up. No cards are due." />
          )}
        </section>
      ) : (
        <section className="panel inset">
          {cards.length ? (
            cards.map((x) => (
              <div className="record" key={x.id}>
                <div className="record-row">
                  <div className="row-main">
                    <strong>{x.front}</strong>
                    <small>
                      {x.back} · {previous(x.id)?.due ?? "Ready for review"}
                    </small>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Edit flashcard"
                      onClick={() => edit("card", undefined, x)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Delete flashcard"
                      onClick={() => {
                        if (confirm("Delete this card and its review history?"))
                          void remove([
                            x.id,
                            ...reviews
                              .filter((r) => r.card === x.id)
                              .map((r) => r.id),
                          ]).catch((e) => setError(String(e)));
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                {previous(x.id) && (
                  <details className="record-details">
                    <summary>Review history</summary>
                    {reviews
                      .filter((r) => r.card === x.id)
                      .map((r) => (
                        <div className="mini-row" key={r.id}>
                          {r.date} · Grade {r.grade} · Next due {r.due}
                        </div>
                      ))}
                  </details>
                )}
              </div>
            ))
          ) : (
            <Empty text="Add a card to begin reviewing." />
          )}
        </section>
      )}
    </>
  );
}
export const trackValue = (value: string) => value as Track;
