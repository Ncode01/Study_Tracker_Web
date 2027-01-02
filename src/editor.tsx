import { InkSelect, options } from "./ink";
import { SingleTopic } from "./topic-picker";
import { AssessmentEditor } from "./assessments";
import { profileFor } from "./pilot";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { X } from "lucide-react";
import { itemsOf, itemSchema, makeBase, type EditorKind } from "./domain";
import { colomboTime, dayKey } from "./calculations";
import { useWorkspace, type Draft } from "./workspace";
import {
  assertLinkedSessionDurationFitsWindow,
  assertSessionIdentityPreserved,
  hasLinkedSessionHistory,
  losesPreciseSessionIntervals,
} from "./session-editor";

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
export const labels: Record<EditorKind, string> = {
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
const forms: Record<EditorKind, Field[]> = {
  subject: [],
  topic: [
    ["parent", "Parent topic", "reference"],
    description,
    difficulty,
    minutes,
    num("order", "Display order"),
    ["revised", "Last revised", "date"],
    url,
  ],
  session: [date(), ["time", "Start time (Colombo)", "time"], minutes, notes],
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
    num("durationMinutes", "Duration in minutes (optional)"),
    description,
    priority,
    notes,
  ],
  assessment: [
    date(),
    source,

    num("score", "Score"),
    num("maximum", "Maximum score"),
    minutes,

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
  const { username } = useWorkspace();
  return draft.kind === "assessment" &&
    (profileFor(username) ||
      draft.defaults?.occurrence ||
      (draft.record?.kind === "assessment" && draft.record.occurrence)) ? (
    <AssessmentEditor draft={draft} close={close} />
  ) : (
    <RecordEditor draft={draft} close={close} />
  );
}
function RecordEditor({ draft, close }: { draft: Draft; close: () => void }) {
  const { items, save, remove, topics, user, username } = useWorkspace();
  const { kind, record, defaults } = draft;
  const ref = useRef<HTMLDialogElement>(null);
  const pointerDownBackdrop = useRef(false);
  const base = useRef<ReturnType<typeof makeBase> | null>(null);
  const backdropHit = (
    clientX: number,
    clientY: number,
    dialog: HTMLDialogElement,
  ) => {
    const rect = dialog.getBoundingClientRect();
    return !(
      rect.top <= clientY &&
      clientY <= rect.top + rect.height &&
      rect.left <= clientX &&
      clientX <= rect.left + rect.width
    );
  };
  const noteDraftKey =
    kind === "note"
      ? "studyforge-note-draft:" +
        user.uid +
        ":" +
        (record?.id ?? defaults?.topic ?? defaults?.subject ?? "new")
      : "";
  const [noteDraft] = useState(() => {
    if (!noteDraftKey) return {};
    try {
      const value = JSON.parse(localStorage.getItem(noteDraftKey) ?? "null");
      return value &&
        typeof value.title === "string" &&
        typeof value.content === "string"
        ? {
            title: value.title,
            content: value.content,
            ...(typeof value.reference === "string"
              ? { reference: value.reference }
              : {}),
          }
        : {};
    } catch {
      return {};
    }
  });
  const [draftStatus, setDraftStatus] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const savedSession = record?.kind === "session" ? record : undefined;
  const linkedSession = Boolean(savedSession && hasLinkedSessionHistory(savedSession));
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
    track: "al-2028",
    date: ["session", "block", "attempt", "retest"].includes(kind)
      ? sessionDate
      : "",
    time: kind === "event" ? "" : sessionTime,
    minutes: ["block", "attempt"].includes(kind) ? 30 : "",
    order: itemsOf(items, "topic").length,
    ...(kind === "topic" ? { status: "Not started", mastery: "Untested" } : {}),
    content: "",
    pinned: false,
    ...Object.fromEntries(
      forms[kind].filter((x) => x[3]).map((x) => [x[0], x[3]?.[0]]),
    ),
    ...(kind === "retest" && defaults?.topic && profileFor(username)
      ? { outcome: "" }
      : {}),
    ...defaults,
    ...record,
    ...noteDraft,
    ...(savedSession ? { minutes: savedSession.seconds / 60 } : null),
  };
  const {
    control,
    register,
    watch,
    subscribe,
    setValue,
    handleSubmit,
    formState,
  } = useForm({
    defaultValues,
  });
  const subject = watch("subject") as string;
  const selection = watch("topic") as string;
  const prerequisites = (watch("prerequisiteIds") ?? []) as string[];
  const prerequisiteOptions =
    kind === "topic"
      ? topics.leaves.filter(
          (topic) =>
            topic.id !== record?.id &&
            topic.track === (record?.track ?? defaults?.track ?? "al-2028") &&
            !prerequisites.includes(topic.id),
        )
      : [];
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (!noteDraftKey) return;
    return subscribe({
      name: ["title", "content", "reference"],
      formState: { values: true },
      callback: ({ values }) => {
        try {
          localStorage.setItem(
            noteDraftKey,
            JSON.stringify({
              title: String(values.title ?? ""),
              content: String(values.content ?? ""),
              reference: String(values.reference ?? ""),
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
    ...(!["subject", "retest", "card"].includes(kind) && !linkedSession
      ? [["subject", "Subject or category", "reference"] as Field]
      : []),
    ...(!["subject", "topic", "retest", "card"].includes(kind) && !linkedSession
      ? [["topic", "Topic", "reference"] as Field]
      : []),
    ...forms[kind].filter(([id]) => !linkedSession || !["date", "time"].includes(id)),
  ];
  const submit = handleSubmit(async (values) => {
    setError("");
    try {
      if (kind === "retest" && !values.outcome)
        throw Error("Choose the result of your attempt.");
      if (kind === "retest" && String(values.date) > dayKey())
        throw Error("A retest cannot be recorded in the future.");
      const data = Object.fromEntries(
        Object.entries(values).filter(
          ([, v]) =>
            v !== "" &&
            v !== undefined &&
            !(typeof v === "number" && Number.isNaN(v)),
        ),
      );
      if (kind === "session") {
        const seconds = Math.round(Number(data.minutes) * 60);
        const unchanged = savedSession && (
          linkedSession
            ? seconds === savedSession.seconds
            : data.date === sessionDate && data.time === sessionTime && seconds === savedSession.seconds
        );
        const started = linkedSession && savedSession
          ? savedSession.started
          : unchanged
            ? savedSession.started
            : colomboTime(String(data.date), String(data.time));
        if (linkedSession && savedSession)
          assertLinkedSessionDurationFitsWindow(savedSession, seconds);
        if (
          linkedSession && savedSession &&
          losesPreciseSessionIntervals(savedSession, seconds) &&
          !window.confirm("Changing the recorded duration removes precise active interval detail from this session. Continue?")
        ) return;
        Object.assign(data, {
          started,
          seconds,
          paused: linkedSession && savedSession ? savedSession.paused : unchanged ? savedSession.paused : 0,
          intervals: unchanged ? savedSession.intervals : undefined,
          ended: linkedSession && savedSession
            ? savedSession.ended
            : unchanged
            ? savedSession.ended
            : new Date(Date.parse(started) + seconds * 1000).toISOString(),
          mode: savedSession?.mode ?? "Manual",
          classification:
            data.classification ??
            savedSession?.classification ??
            (!savedSession ? "independent-study" : undefined),
        });
      }
      base.current ??= makeBase();
      if (kind === "assessment" && data.topic && !data.topicIds)
        data.topicIds = [data.topic];
      const result = itemSchema.safeParse({ ...base.current, ...data, kind });
      if (!result.success)
        throw new Error(
          result.error.issues
            .map((x) => x.path.join(" ") + " · " + x.message)
            .join("\n"),
        );
      if (savedSession && result.data.kind === "session")
        assertSessionIdentityPreserved(savedSession, result.data);
      await save(result.data, record ?? null);
      if (noteDraftKey) {
        try {
          localStorage.removeItem(noteDraftKey);
        } catch {
          /* The record was saved. */
        }
      }
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  });
  const references: Record<string, { id: string; title: string }[]> = {
    subject: itemsOf(items, "subject").sort((a, b) => a.id.localeCompare(b.id)),
    topic: topics
      .under(subject)
      .concat(
        record &&
          "topic" in record &&
          record.topic &&
          record.subject === subject
          ? itemsOf(items, "topic").filter(
              (topic) =>
                topic.id === record.topic &&
                !topics.under(subject).some((row) => row.id === topic.id),
            )
          : [],
      ),
    parent: itemsOf(items, "topic").filter(
      (x) => x.subject === subject && x.id !== record?.id && !x.archived,
    ),
    task: itemsOf(items, "task").filter(
      (x) => !x.subject || x.subject === subject,
    ),
    problem: itemsOf(items, "problem"),
    mistake: itemsOf(items, "mistake"),
    deck: itemsOf(items, "deck"),
    assessment: itemsOf(items, "assessment").filter(
      (x) =>
        x.track === (record?.track ?? defaults?.track ?? "al-2028") &&
        (!subject || !x.subject || x.subject === subject),
    ),
  };
  if (
    record?.kind === "mistake" &&
    record.assessment &&
    !references.assessment.some((entry) => entry.id === record.assessment)
  )
    references.assessment.push({
      id: record.assessment,
      title: "Unavailable assessment (" + record.assessment + ")",
    });
  const contextual =
    !!profileFor(username) &&
    !!defaults?.topic &&
    ["note", "mistake", "retest"].includes(kind);
  const advanced = ["assessment", "source", "cause", "date"];
  const renderField = ([id, label, type, values]: Field) => {
    if (contextual && ["topic", "subject", "mistake"].includes(id)) return null;
    if (contextual && kind === "mistake" && id === "description")
      label = "What went wrong?";
    if (contextual && kind === "mistake" && id === "approach")
      label = "Better approach";
    if (contextual && kind === "note" && id === "content") label = "Note";

    if (contextual && (type === "select" || id === "assessment")) {
      const choices =
        id === "assessment"
          ? [
              { value: "", label: "No assessment" },
              ...references.assessment.map((a) => ({
                value: a.id,
                label: a.title,
              })),
            ]
          : options(values ?? []);
      return (
        <label key={id}>
          {label}
          <Controller
            name={id}
            control={control}
            render={({ field }) => (
              <InkSelect
                label={label}
                items={choices}
                value={String(field.value ?? "")}
                onValue={field.onChange}
                required={id === "outcome"}
                disabled={busy}
              />
            )}
          />
        </label>
      );
    }
    const field = register(id, { valueAsNumber: type === "number" });
    if (id === "topic" && subject && profileFor(username))
      return (
        <div className="wide" key={subject}>
          <SingleTopic
            value={selection}
            subject={subject}
            topics={topics}
            onChange={(id) => {
              setValue("topic", id, { shouldDirty: true });
              if (kind === "assessment") setValue("topicIds", undefined);
            }}
          />
        </div>
      );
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
              if (id === "subject") {
                setValue("topic", "");
                setValue("parent", "");
                setValue("topicIds", undefined);
                setValue("task", "");
                setValue("assessment", "");
              }
              if (id === "topic" && kind === "assessment")
                setValue("topicIds", undefined);
            }}
          >
            {type === "reference" && <option value="">Select…</option>}
            {type === "reference"
              ? references[id]?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))
              : values?.map((v) => (
                  <option key={v} value={v}>
                    {v}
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
  };
  const standaloneDeletable = new Set<EditorKind>([
    "event",
    "retest",
    "note",
    "task",
    "block",
    "attempt",
    "goal",
  ]);
  const busy = formState.isSubmitting || deleting;
  const canDelete = Boolean(record?.id && standaloneDeletable.has(kind));
  return (
    <dialog
      ref={ref}
      aria-labelledby="entry-heading"
      {...({ closedby: busy ? "none" : "any" } as Record<string, string>)}
      onPointerDown={(e) => {
        if (busy || "closedBy" in HTMLDialogElement.prototype) {
          pointerDownBackdrop.current = false;
          return;
        }
        pointerDownBackdrop.current =
          e.target === e.currentTarget &&
          backdropHit(e.clientX, e.clientY, e.currentTarget);
      }}
      onClick={(e) => {
        if (busy || "closedBy" in HTMLDialogElement.prototype) return;
        const wasBackdrop = pointerDownBackdrop.current;
        pointerDownBackdrop.current = false;
        if (
          wasBackdrop &&
          e.target === e.currentTarget &&
          backdropHit(e.clientX, e.clientY, e.currentTarget)
        ) {
          close();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className={"dialog" + (contextual ? " sf-dialog contextEditor" : "")}
    >
      <form onSubmit={submit}>
        <header>
          <div>
            <div className="eyebrow">
              {contextual
                ? topics.byId.get(String(defaults?.topic))?.title
                : "WORKSPACE ENTRY"}
            </div>
            <h2 id="entry-heading">
              {contextual && kind === "retest"
                ? "Record retest"
                : (record ? "Edit " : "Add ") + labels[kind]}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X size={20} />
          </button>
        </header>
        {contextual && kind === "retest" && (
          <p className="attemptPrompt">
            {references.mistake.find((m) => m.id === defaults?.mistake)?.title}
          </p>
        )}
        {kind === "session" && linkedSession && (
          <p className="attemptPrompt">
            This session is linked to academic history. Its topic, subject, date, purpose, classification, and links are locked. Notes and recorded duration remain editable.
            {savedSession?.intervals?.length ? " Changing duration removes precise active interval detail and requires confirmation." : ""}
          </p>
        )}
        <fieldset disabled={busy} className="form-grid">
          {contextual && kind === "mistake" ? (
            <>
              {fields.filter(([id]) => !advanced.includes(id)).map(renderField)}
              <details className="wide">
                <summary>Source, cause and next retest</summary>
                {fields
                  .filter(([id]) => advanced.includes(id))
                  .map(renderField)}
              </details>
            </>
          ) : (
            fields.map(renderField)
          )}
          {kind === "topic" && (subject || prerequisites.length > 0) && (
            <details
              className="wide"
              open={prerequisites.length > 0 || undefined}
            >
              <summary>
                Prerequisites
                {prerequisites.length ? " · " + prerequisites.length : ""}
              </summary>
              {prerequisites.map((id) => (
                <div className="sf-row" key={id}>
                  {topics.byId.get(id)?.title ?? id}
                  <button
                    className="secondary"
                    type="button"
                    onClick={() =>
                      setValue(
                        "prerequisiteIds",
                        prerequisites.filter((value) => value !== id),
                        { shouldDirty: true },
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              {prerequisiteOptions.length > 0 && prerequisites.length < 30 && (
                <InkSelect
                  label="Add a prerequisite"
                  items={[
                    { value: "", label: "Add a prerequisite" },
                    ...prerequisiteOptions.map((topic) => ({
                      value: topic.id,
                      label: [
                        references.subject.find(
                          (entry) => entry.id === topic.subject,
                        )?.title,
                        ...topics
                          .breadcrumb(topic.id)
                          .map((entry) => entry.title),
                      ]
                        .filter(Boolean)
                        .join(" / "),
                    })),
                  ]}
                  value=""
                  onValue={(id) => {
                    if (id)
                      setValue("prerequisiteIds", [...prerequisites, id], {
                        shouldDirty: true,
                      });
                  }}
                />
              )}
            </details>
          )}
          {kind === "session" && linkedSession && (
            <p>Study time classification · {savedSession?.classification ?? "Unspecified"} (locked)</p>
          )}
          {kind === "session" && !linkedSession && (
            <label>
              Study time classification
              <select
                {...register("classification")}
                defaultValue={
                  savedSession?.classification ?? "independent-study"
                }
              >
                <option value="independent-study">Independent study</option>
                <option value="formal-class">Formal instruction</option>
                <option value="supervised-paper">Supervised assessment</option>
                <option value="logistics">Non-study</option>
              </select>
            </label>
          )}
        </fieldset>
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
          {canDelete && record && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={async () => {
                if (!confirm("Delete this " + labels[kind] + "?")) return;
                setDeleting(true);
                setError("");
                try {
                  await remove([record.id]);
                  close();
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          )}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {formState.isSubmitting ? "Saving…" : "Save " + labels[kind]}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
