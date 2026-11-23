import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { X } from "lucide-react";
import {
  itemsOf,
  itemSchema,
  makeBase,
  tracks,
  type Kind,
  type Track,
} from "./domain";
import { colomboTime, dayKey } from "./calculations";
import { useWorkspace, type Draft } from "./workspace";

type Field = [string, string, string?, string[]?];
const text = (id: string, label: string): Field => [id, label];
const area = (id: string, label: string): Field => [id, label, "textarea"];
const num = (id: string, label: string): Field => [id, label, "number"];
const select = (id: string, label: string, ...values: string[]): Field => [
  id,
  label,
  "select",
  values,
];
const date = (label = "Date"): Field => ["date", label, "date"];
const description = area("description", "Description"),
  notes = area("notes", "Notes");
const minutes = num("minutes", "Minutes"),
  source = text("source", "Source"),
  url = ["reference", "Reference URL", "url"] as Field;
const priority = select("priority", "Priority", "Normal", "Low", "High");
const difficulty = select("difficulty", "Difficulty", "Medium", "Easy", "Hard");
export const labels: Record<Kind, string> = {
  subject: "subject or category",
  topic: "syllabus topic",
  session: "study session",
  task: "task",
  block: "study block",
  event: "event",
  assessment: "assessment",
  problem: "problem",
  attempt: "attempt",
  mistake: "mistake",
  retest: "retest",
  note: "note",
  deck: "flashcard deck",
  card: "flashcard",
  review: "review",
  goal: "goal",
};
const forms: Record<Kind, Field[]> = {
  subject: [],
  topic: [
    ["parent", "Parent topic", "reference"],
    description,
    select(
      "status",
      "Status",
      "Not started",
      "Learning",
      "Practicing",
      "Revision needed",
      "Completed",
    ),
    select(
      "mastery",
      "Mastery",
      "Untested",
      "Weak",
      "Developing",
      "Competent",
      "Strong",
    ),
    difficulty,
    minutes,
    num("order", "Display order"),
    ["revised", "Last revised", "date"],
    url,
  ],
  session: [
    date(),
    ["time", "Start time (Colombo)", "time"],
    minutes,
    num("rating", "Focus rating (1–5)"),
    notes,
  ],
  task: [description, date("Due date"), priority, minutes],
  block: [
    date(),
    ["time", "Start time (Colombo)", "time"],
    minutes,
    ["task", "Linked task", "reference"],
  ],
  event: [
    date(),
    ["time", "Time (optional)", "time"],
    description,
    priority,
    notes,
  ],
  assessment: [
    date(),
    source,
    num("year", "Paper year"),
    num("score", "Score"),
    num("maximum", "Maximum score"),
    minutes,
    num("correct", "Correct answers"),
    num("incorrect", "Incorrect answers"),
    num("unanswered", "Unanswered questions"),
    notes,
  ],
  problem: [
    source,
    url,
    difficulty,
    select(
      "status",
      "Status",
      "Not attempted",
      "Attempted",
      "Partially solved",
      "Solved",
      "Revisit",
    ),
    description,
    notes,
    date("Review date"),
  ],
  attempt: [
    ["problem", "Problem", "reference"],
    date(),
    select("outcome", "Outcome", "Unsolved", "Partial", "Solved"),
    minutes,
    text("error", "Error category"),
    num("score", "Score"),
    notes,
  ],
  mistake: [
    source,
    text("question", "Question reference"),
    ["assessment", "Assessment", "reference"],
    select(
      "category",
      "Mistake type",
      "Conceptual",
      "Calculation",
      "Careless",
      "Wrong method",
      "Time management",
      "Incomplete solution",
      "Forgotten theory",
      "Programming logic",
      "Syntax",
      "Other",
    ),
    description,
    area("cause", "Root cause"),
    area("approach", "Correct approach"),
    date("Next retest"),
  ],
  retest: [
    ["mistake", "Mistake", "reference"],
    date(),
    select("outcome", "Outcome", "Needs practice", "Solved independently"),
    notes,
  ],
  note: [area("content", "Markdown"), ["pinned", "Pin note", "checkbox"], url],
  deck: [],
  card: [
    ["deck", "Deck", "reference"],
    text("front", "Front"),
    area("back", "Back"),
  ],
  review: [],
  goal: [
    select(
      "metric",
      "Measure",
      "Daily study minutes",
      "Weekly study minutes",
      "Subject study time",
      "Topic completion",
      "Task completion",
      "Problem solving",
      "Assessment count",
    ),
    num("target", "Target"),
  ],
};
export function Editor({ draft, close }: { draft: Draft; close: () => void }) {
  const { items, save, cloud, user } = useWorkspace();
  const { kind, record, defaults } = draft;
  const ref = useRef<HTMLDialogElement>(null);
  const noteDraftKey =
    kind === "note"
      ? "studyforge-note-draft:" +
        (cloud ? user?.uid : "local") +
        ":" +
        (record?.id ?? defaults?.topic ?? "new")
      : "";
  const [noteDraft] = useState(() => {
    if (!noteDraftKey) return {};
    try {
      const value = JSON.parse(localStorage.getItem(noteDraftKey) ?? "null");
      return value &&
        typeof value.title === "string" &&
        typeof value.content === "string"
        ? { title: value.title, content: value.content }
        : {};
    } catch {
      return {};
    }
  });
  const [draftStatus, setDraftStatus] = useState("");
  const [error, setError] = useState("");
  const savedSession = record?.kind === "session" ? record : undefined;
  const sessionDate = savedSession
    ? dayKey(new Date(savedSession.started))
    : dayKey();
  const sessionTime = savedSession
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Colombo",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(savedSession.started))
    : "16:00";
  const defaultValues: Record<string, unknown> = {
    track:
      kind === "problem" || kind === "attempt" ? "ai-olympiads" : "al-2028",
    date: [
      "session",
      "block",
      "event",
      "assessment",
      "attempt",
      "retest",
    ].includes(kind)
      ? sessionDate
      : "",
    time: kind === "event" ? "" : sessionTime,
    minutes: ["session", "block", "attempt"].includes(kind) ? 30 : "",
    order: itemsOf(items, "topic").length,
    maximum: 100,
    content: "",
    pinned: false,
    ...Object.fromEntries(
      forms[kind].filter((x) => x[3]).map((x) => [x[0], x[3]?.[0]]),
    ),
    ...defaults,
    ...record,
    ...noteDraft,
    ...(savedSession ? { minutes: savedSession.seconds / 60 } : null),
  };
  const { register, watch, subscribe, setValue, handleSubmit, formState } =
    useForm({
      defaultValues,
    });
  const track = watch("track") as Track,
    subject = watch("subject") as string;
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    if (!noteDraftKey) return;
    return subscribe({
      name: ["title", "content"],
      formState: { values: true },
      callback: ({ values }) => {
        try {
          localStorage.setItem(
            noteDraftKey,
            JSON.stringify({
              title: String(values.title ?? ""),
              content: String(values.content ?? ""),
            }),
          );
          setDraftStatus("Draft saved in this browser.");
        } catch {
          setDraftStatus(
            "Browser storage is unavailable. Save the note before closing.",
          );
        }
      },
    });
  }, [noteDraftKey, subscribe]);
  const fields: Field[] = [
    ...(!["session", "attempt", "retest", "card"].includes(kind)
      ? [text("title", "Title")]
      : []),
    ...(!["problem", "attempt", "retest", "card"].includes(kind)
      ? [["track", "Track", "select", Object.keys(tracks)] as Field]
      : []),
    ...(!["subject", "retest", "card"].includes(kind)
      ? [["subject", "Subject or category", "reference"] as Field]
      : []),
    ...(!["subject", "topic", "retest", "card"].includes(kind)
      ? [["topic", "Topic", "reference"] as Field]
      : []),
    ...forms[kind],
  ];
  const submit = handleSubmit(async (values) => {
    setError("");
    try {
      const data = Object.fromEntries(
        Object.entries(values).filter(
          ([, v]) =>
            v !== "" &&
            v !== undefined &&
            !(typeof v === "number" && Number.isNaN(v)),
        ),
      );
      if (kind === "session") {
        const unchanged =
          savedSession &&
          data.date === sessionDate &&
          data.time === sessionTime &&
          Math.round(Number(data.minutes) * 60) === savedSession.seconds;
        const started = unchanged
          ? savedSession.started
          : colomboTime(String(data.date), String(data.time));
        const seconds = Math.round(Number(data.minutes) * 60);
        Object.assign(data, {
          started,
          seconds,
          paused: unchanged ? savedSession.paused : 0,
          ended: unchanged
            ? savedSession.ended
            : new Date(Date.parse(started) + seconds * 1000).toISOString(),
          mode: savedSession?.mode ?? "Manual",
        });
      }
      const result = itemSchema.safeParse({ ...makeBase(), ...data, kind });
      if (!result.success)
        throw new Error(
          result.error.issues
            .map((x) => x.path.join(" ") + " · " + x.message)
            .join("\n"),
        );
      await save(result.data);
      if (noteDraftKey) localStorage.removeItem(noteDraftKey);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  });
  const references: Record<string, { id: string; title: string }[]> = {
    subject: itemsOf(items, "subject").filter((x) => x.track === track),
    topic: itemsOf(items, "topic").filter((x) => x.subject === subject),
    parent: itemsOf(items, "topic").filter(
      (x) => x.subject === subject && x.id !== record?.id,
    ),
    task: itemsOf(items, "task").filter((x) => x.track === track),
    problem: itemsOf(items, "problem"),
    mistake: itemsOf(items, "mistake"),
    deck: itemsOf(items, "deck"),
    assessment: itemsOf(items, "assessment").filter((x) => x.track === track),
  };
  return (
    <dialog ref={ref} onCancel={close} className="dialog">
      <form onSubmit={submit}>
        <header>
          <div>
            <div className="eyebrow">WORKSPACE ENTRY</div>
            <h2>
              {record ? "Edit" : "Add"} {labels[kind]}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            onClick={close}
          >
            <X size={20} />
          </button>
        </header>
        <div className="form-grid">
          {fields
            .filter(
              ([id]) =>
                !(
                  track === "al-2028" &&
                  ["correct", "incorrect", "unanswered"].includes(id)
                ),
            )
            .map(([id, label, type, values]) => {
              const field = register(id, { valueAsNumber: type === "number" });
              return (
                <label key={id} className={type === "textarea" ? "wide" : ""}>
                  {label}
                  {type === "textarea" ? (
                    <textarea {...field} rows={3} />
                  ) : type === "select" || type === "reference" ? (
                    <select
                      {...field}
                      onChange={(e) => {
                        void field.onChange(e);
                        if (id === "track") {
                          setValue("subject", "");
                          setValue("topic", "");
                          setValue("parent", "");
                        }
                        if (id === "subject") {
                          setValue("topic", "");
                          setValue("parent", "");
                        }
                      }}
                    >
                      {type === "reference" && (
                        <option value="">Select…</option>
                      )}
                      {type === "reference"
                        ? references[id]?.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.title}
                            </option>
                          ))
                        : values?.map((v) => (
                            <option key={v} value={v}>
                              {id === "track" ? tracks[v as Track] : v}
                            </option>
                          ))}
                    </select>
                  ) : (
                    <input
                      {...field}
                      type={type ?? "text"}
                      step={type === "number" ? "any" : undefined}
                    />
                  )}
                </label>
              );
            })}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {draftStatus && (
          <p className="draft-status" role="status">
            {draftStatus}
          </p>
        )}
        <footer>
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? "Saving…" : "Save " + labels[kind]}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
