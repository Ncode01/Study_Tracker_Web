import { useLeaveGuard } from "./use-leave-guard";
import { useEffect, useState, type ReactNode } from "react";
import { useWorkspace } from "./workspace";
import { TopicList } from "./topic-picker";
import { TopicDetail } from "./topic-detail";
import { EntryForm } from "./planner";
import { useFocusLink, useToday } from "./study-ui";
import {
  learningOf,
  sources,
  sourceLabels,
  type Source,
  coverageForTopic,
} from "./al";
import { LEARNING, makeBase, type Item } from "./domain";

type Exam = Item<"exam">;
type Topic = Item<"topic">;
type Lesson = Item<"lesson">;
type Draft = {
  exam?: Exam;
  base: ReturnType<typeof makeBase>;
  ids: string[];
  source: Source;
  attendance: Lesson["attendance"];
  date: string;
  notes: string;
  certainty: Exam["scopeStatus"];
};

function Learning({ topic }: { topic: Topic }) {
  const { saveTopicLearning, sync } = useWorkspace();
  const [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  return (
    <div>
      <select
        aria-label={"Learning status · " + topic.title}
        value={learningOf(topic)}
        disabled={
          pending || sync === "Offline" || sync === "Cached" || sync === "Error"
        }
        onChange={async (e) => {
          const value = e.target.value as (typeof LEARNING)[number];
          setPending(true);
          setMessage("Saving…");
          try {
            await saveTopicLearning(topic, value);
            setMessage("Saved");
          } catch (err) {
            setMessage(String(err));
          } finally {
            setPending(false);
          }
        }}
      >
        {LEARNING.map((v) => (
          <option key={v} value={v}>
            {v === "Practicing" ? "Practising" : v}
          </option>
        ))}
      </select>
      {message && <small role="status">{message}</small>}
    </div>
  );
}
export function PilotMap({
  subject,
  exam,
  exams,
  choose,
  editExam,
  selected,
  close,
  open,
  filter,
  tools,
  reset,
  rows,
}: {
  subject: Item<"subject">;
  exam?: Exam;
  exams: Exam[];
  choose: (id: string) => void;
  editExam: (exam?: Exam) => void;
  selected?: Topic;
  close: () => void;
  open: (id: string) => void;
  filter?: (t: Topic) => boolean;
  tools: ReactNode;
  reset: () => void;
  rows: Map<string, { coverage: ReturnType<typeof coverageForTopic> }>;
}) {
  const w = useWorkspace(),
    today = useToday(),
    focus = useFocusLink();
  const active = w.useTimer((s) => !!s.active);
  const [draft, setDraft] = useState<Draft>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [task, setTask] = useState<Topic>();
  const limit = draft?.exam ? 500 : 300,
    count = draft?.ids.length ?? 0;
  const selecting = !!draft;
  useLeaveGuard(selecting);
  useEffect(() => {
    if (!selecting || busy) return;
    function cancelOnEscape(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !document.querySelector("dialog[open]") &&
        confirm("Cancel topic selection?")
      ) {
        setDraft(undefined);
        setError("");
      }
    }
    window.addEventListener("keydown", cancelOnEscape);
    return () => window.removeEventListener("keydown", cancelOnEscape);
  }, [selecting, busy]);
  const change = (patch: Partial<Draft>) => {
    if (draft) setDraft({ ...draft, ...patch });
  };
  function begin(source: Source = "school", ids: string[] = [], target?: Exam) {
    setMessage("");
    setError("");
    setDraft({
      base: makeBase(),
      source,
      ids,
      exam: target,
      attendance: "attended",
      date: today,
      notes: "",
      certainty: target?.scopeStatus ?? "unknown",
    });
  }
  async function commit() {
    if (!draft || busy) return;
    const {
      exam: target,
      base,
      source,
      ids,
      date,
      attendance,
      notes,
      certainty,
    } = draft;
    const enable =
      !target &&
      source === "tuition" &&
      w.prefs.tuitionEnabled[subject.id] === false;
    if (enable && !confirm("Enable Class tracking for " + subject.title + "?"))
      return;
    setBusy(true);
    setError("");
    try {
      if (target)
        await w.saveExam(
          { ...target, topicIds: ids, scopeStatus: certainty },
          target,
        );
      else {
        if (enable)
          await w.savePreferences(
            {
              ...w.prefs,
              tuitionEnabled: { ...w.prefs.tuitionEnabled, [subject.id]: true },
            },
            w.prefs,
          );
        await w.saveLesson({
          ...base,
          subject: subject.id,
          track: "al-2028",
          kind: "lesson",
          source,
          date,
          attendance,
          topicIds: ids,
          notes: notes || undefined,
          caughtUpTopicIds: [],
        });
      }
      setDraft(undefined);
      setMessage(
        (target ? "Exam scope" : sourceLabels[source] + " lesson") +
          " saved · " +
          ids.length +
          " topics",
      );
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }
  const cancel = () => {
    setDraft(undefined);
    setError("");
  };
  const invalid =
    draft?.exam && draft.certainty === "unknown" ? count > 0 : !count;
  return (
    <div className="panel inset sf-stack studyBook">
      {!draft ? (
        <>
          <div className="actions">
            <button className="primary" onClick={() => begin()}>
              Record lesson
            </button>
            <button
              className="secondary"
              onClick={() =>
                w.edit("topic", { subject: subject.id, track: "al-2028" })
              }
            >
              Add topic
            </button>
            <button className="bare" onClick={() => editExam()}>
              New exam
            </button>
          </div>
          {exams.some((e) => !e.archived) && (
            <div className="actions examStrip">
              <select
                aria-label="Selected exam"
                value={exam?.id ?? ""}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Next upcoming exam</option>
                {exams
                  .filter((e) => !e.archived)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                    </option>
                  ))}
              </select>
              {exam && (
                <>
                  <span>
                    {exam.date ?? "Date unknown"} · {exam.scopeStatus} ·{" "}
                    {exam.topicIds.length} topics
                  </span>
                  <button
                    className="secondary"
                    onClick={() => begin("school", exam.topicIds, exam)}
                  >
                    Edit included topics
                  </button>
                  <button className="bare" onClick={() => editExam(exam)}>
                    Exam details
                  </button>
                </>
              )}
            </div>
          )}
        </>
      ) : (
        <fieldset className="sf-stack" disabled={busy}>
          {draft.exam ? (
            <div className="actions">
              <strong>{draft.exam.title}</strong>
              {draft.exam.date ?? "Date unknown"}
              <label>
                Scope certainty
                <select
                  value={draft.certainty}
                  onChange={(e) => {
                    const certainty = e.target.value as Exam["scopeStatus"];
                    if (
                      certainty === "unknown" &&
                      count &&
                      !confirm(
                        "Clear all included topics and mark the scope unknown?",
                      )
                    )
                      return;
                    change({
                      certainty,
                      ids: certainty === "unknown" ? [] : draft.ids,
                    });
                  }}
                >
                  <option value="unknown">Unknown</option>
                  <option value="tentative">Tentative</option>
                  <option value="confirmed">Confirmed</option>
                </select>
              </label>
            </div>
          ) : (
            <>
              <div className="actions">
                {sources.map((source) => (
                  <button
                    key={source}
                    className="secondary"
                    aria-pressed={source === draft.source}
                    onClick={() => change({ source })}
                  >
                    {sourceLabels[source]}
                  </button>
                ))}
                <label>
                  Date
                  <input
                    type="date"
                    value={draft.date}
                    onChange={(e) => change({ date: e.target.value })}
                  />
                </label>
                <label>
                  Attendance
                  <select
                    value={draft.attendance}
                    onChange={(e) =>
                      change({
                        attendance: e.target.value as Lesson["attendance"],
                      })
                    }
                  >
                    <option value="attended">Attended</option>
                    <option value="missed">Missed</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </label>
              </div>
              <details>
                <summary>Lesson notes</summary>
                <textarea
                  aria-label="Lesson notes"
                  maxLength={500}
                  value={draft.notes}
                  onChange={(e) => change({ notes: e.target.value })}
                />
              </details>
            </>
          )}
        </fieldset>
      )}
      {draft && (
        <div className="actions saveStrip">
          {error && <p role="alert">{error}</p>}
          <button
            className="primary"
            disabled={
              busy ||
              invalid ||
              count > limit ||
              !draft.date ||
              w.sync === "Offline" ||
              w.sync === "Cached" ||
              w.sync === "Error"
            }
            onClick={commit}
          >
            {busy ? "Saving…" : draft.exam ? "Save scope" : "Save lesson"} (
            {count} topics)
          </button>
          <button className="secondary" disabled={busy} onClick={cancel}>
            Cancel
          </button>
          {count > limit
            ? "Select up to " + limit + " topics."
            : invalid
              ? count
                ? "Choose tentative or confirmed."
                : "Tick topics or chapters."
              : null}
        </div>
      )}
      {message && <small role="status">{message}</small>}
      {(w.sync === "Offline" || w.sync === "Cached" || w.sync === "Error") && (
        <small role="status">
          Read only until your workspace reconnects. You can still use the
          timer.
        </small>
      )}
      <div inert={busy}>
        <TopicList
          onPick={open}
          topics={w.topics}
          subject={subject.id}
          tools={tools}
          reset={reset}
          filter={filter ? (r) => filter(r.topic) : undefined}
          selection={
            draft
              ? { selected: draft.ids, setSelected: (ids) => change({ ids }) }
              : undefined
          }
          chapterTools={
            !draft
              ? (id) => (
                  <button className="bare" onClick={() => open(id)}>
                    Chapter details
                  </button>
                )
              : undefined
          }
          heading={
            !draft && (
              <div className="studyLine bookHead">
                {[
                  "Topic",
                  "School",
                  "Class",
                  "My learning",
                  "Exam",
                  "Focus",
                ].map((s) => (
                  <small key={s}>{s}</small>
                ))}
              </div>
            )
          }
          render={({ topic, context }) => {
            const row = rows.get(topic.id)!;
            const scope =
              !exam || exam.scopeStatus === "unknown"
                ? "Unknown"
                : exam.topicIds.includes(topic.id)
                  ? exam.scopeStatus
                  : "Outside";
            return (
              <div className="studyLine">
                <div>
                  <button
                    className="bare topicLink"
                    onClick={() => open(topic.id)}
                  >
                    {topic.title}
                  </button>
                  {context && <small>{context}</small>}
                  {topic.schedule && topic.schedule.due <= today && (
                    <small>
                      {topic.schedule.due < today ? "Overdue" : "Due today"}
                    </small>
                  )}
                </div>
                {sources.map((s) => {
                  const c = row.coverage[s];
                  const status =
                    c.status === "not-applicable"
                      ? "N/A"
                      : c.missed.length
                        ? "Missed"
                        : c.status === "covered"
                          ? "Covered"
                          : c.status === "unknown"
                            ? "Unknown"
                            : "No record";
                  return (
                    <small
                      key={s}
                      aria-label={
                        topic.title + " · " + sourceLabels[s] + " · " + status
                      }
                      title={
                        topic.title + " · " + sourceLabels[s] + " · " + status
                      }
                    >
                      <span>{sourceLabels[s]} </span>
                      {status}
                    </small>
                  );
                })}
                <Learning topic={topic} />
                <small title={topic.title + " · Exam · " + scope}>
                  <span>Exam </span>
                  {scope}
                </small>
                <button
                  className="secondary"
                  aria-label={
                    (active ? "View timer" : "Start") + " · " + topic.title
                  }
                  onClick={() =>
                    active
                      ? focus()
                      : focus({ subject: subject.id, topic: topic.id })
                  }
                >
                  {active ? "Timer" : "Start"}
                </button>
              </div>
            );
          }}
        />
      </div>
      {selected && (
        <TopicDetail
          key={selected.id}
          topic={selected}
          close={close}
          actions={
            <div className="actions">
              <button
                className="secondary"
                onClick={() => {
                  close();
                  setTask(selected);
                }}
              >
                Add to plan
              </button>
              {sources.map((s) => (
                <button
                  key={s}
                  className="bare"
                  onClick={() => {
                    close();
                    begin(s, [selected.id]);
                  }}
                >
                  Record {sourceLabels[s].toLowerCase()} lesson
                </button>
              ))}
            </div>
          }
        />
      )}
      {task && (
        <EntryForm
          draft={{ kind: "task", context: task }}
          date={today}
          close={() => setTask(undefined)}
        />
      )}
    </div>
  );
}
