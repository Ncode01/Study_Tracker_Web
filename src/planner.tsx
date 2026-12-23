import { SingleTopic } from "./topic-picker";
import {
  useState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  ArrowUp,
  ArrowDown,
  Pencil,
  RefreshCw,
  Atom,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Clock3,
  Ellipsis,
  FlaskConical,
  GripVertical,
  Moon,
  Pin,
  Plus,
  School,
  Sigma,
  Sparkles,
} from "lucide-react";
import {
  itemSchema,
  itemsOf,
  makeBase,
  categories,
  PURPOSES,
  type Item,
  type DayType,
} from "./domain";
import { defaultPreferences, movePlan, upcomingExams } from "./al";
import {
  weekStart,
  shiftDay,
  independentSecondsForDay,
  formatDuration,
} from "./calculations";
import {
  agendaForDay,
  agendaForRange,
  dayAvailability,
  clock,
  minute,
  proposeReplan,
  planBaselines,
  remainingTaskMinutes,
  overlaps,
  DEFAULT_PERSONAL_ROUTINE,
  dayTypeLabels,
  routineAvailability,
  routineDayType,
  taskCompleted,
  availableSlots,
} from "./planning";
import { StudyDialog, TopicPicker, useFocusLink, useToday } from "./study-ui";
import { Masthead } from "./notebook-ui";
import { PlannerBooks } from "./study-sketch";
import { useWorkspace } from "./workspace";
import { subjectGroup, monthDays } from "./notebook-data";
import { palette } from "./pilot";
import {
  rankAcademicWork,
  suggestedCorrectionMinutes,
} from "./academic-workload";
import {
  activityLabels,
  occurrenceStatus,
  OccurrenceEditor,
  SeriesEditor,
} from "./commitment-editor";
import { CorrectionEditor } from "./assessments";
import type { ScheduledActivity } from "./schedule";

type Entry = Item<"task" | "block" | "milestone" | "plannerDay">;
type Draft = {
  kind: Entry["kind"];
  entry?: Entry;
  context?: Item<"topic">;
  seed?: Item<"milestone">;
  assessment?: Item<"assessment">;
  schedule?: boolean;
  slot?: { start: number; end: number };
  suggestedAvailability?: {
    startMinute: number;
    endMinute: number;
    focusBudgetMinutes?: number;
  };
};
const labels = {
  task: "study",
  block: "commitment",
  milestone: "milestone",
  plannerDay: "availability",
};
const duration = (m: number) => formatDuration(60 * m).replace("h 0m", "h");
const pretty = (
  date: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  },
) =>
  new Date(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
export function focusPlan(item: Item<"task" | "block">, items: Item[]) {
  const task =
    item.kind === "task"
      ? item
      : itemsOf(items, "task").find((t) => t.id === item.task);
  return {
    subject: item.subject ?? task?.subject,
    topic: item.topic ?? task?.topic,
    planId: task?.id,
    task: task?.id,
    block: item.kind === "block" ? item.id : undefined,
    purpose: task?.purpose ?? ("Learning" as const),
  };
}
export function EntryForm({
  draft,
  date,
  close,
}: {
  draft: Draft;
  date: string;
  close: () => void;
}) {
  const { items, save, remove, prefs, topics } = useWorkspace();
  const { entry, kind, seed, assessment } = draft;
  const day = entry?.kind === "plannerDay" ? entry : undefined;
  const task = entry?.kind === "task" ? entry : undefined;
  const goal = entry?.kind === "milestone" ? entry : undefined;
  const block = entry?.kind === "block" ? entry : undefined;
  const correctionId = task?.assessment ?? assessment?.id;
  const [topic, setTopic] = useState(draft.context?.id ?? task?.topic ?? "");
  const [studyTitle, setTitle] = useState(
    draft.context?.title ??
      task?.title ??
      (assessment ? ("Correct " + assessment.title).slice(0, 200) : ""),
  );
  const [estimate, setEstimate] = useState(
    String(
      task?.minutes ??
        (assessment
          ? suggestedCorrectionMinutes(assessment, itemsOf(items, "mistake"))
          : ""),
    ),
  );
  const [subject, setSubject] = useState(
    day?.prioritySubject ??
      task?.subject ??
      goal?.subject ??
      draft.context?.subject ??
      seed?.subject ??
      assessment?.subject ??
      "",
  );
  const [selected, setSelected] = useState(goal?.topicIds ?? []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [base] = useState(makeBase);
  // The transaction can resolve before the shared listener publishes its snapshot.
  const [receipt, setReceipt] = useState<Item>();
  useEffect(() => {
    if (!receipt) return;
    const current = items.find((item) => item.id === receipt.id);
    if (current && JSON.stringify(current) === JSON.stringify(receipt)) close();
  }, [receipt, items, close]);

  const [copy, setCopy] = useState(day);
  const [suggestion, setSuggestion] = useState(draft.suggestedAvailability);
  const previous = dayAvailability(items, shiftDay(date, -1));
  const [chosen, setChosen] = useState(entry ? (entry.date ?? "") : date);
  const moved = task && chosen !== (task.date ?? "");
  const linked =
    task && itemsOf(items, "block").some((b) => b.task === task.id);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const str = (key: string) => String(data.get(key) ?? "").trim();
    const num = (key: string) => Number(str(key));
    const common = {
      ...base,
      id:
        !entry && assessment && assessment.id.length <= 96
          ? "fix-" + assessment.id
          : base.id,
      track: "al-2028" as const,
    };
    const title = str("title");
    const start = str("start");
    setBusy(true);
    setError("");
    try {
      let item: Entry;
      if (kind === "plannerDay") {
        const window = minute(str("end")) - minute(start);
        if (window <= 0 || num("budget") > window)
          throw Error(
            "End must follow start and the budget must fit inside your available hours.",
          );
        item = {
          ...common,
          ...day,
          kind,
          id: "planner-day-" + date,
          date,
          startMinute: minute(start),
          endMinute: str("end") === "24:00" ? 1440 : minute(str("end")),
          focusBudgetMinutes: num("budget"),
          blockMinutes: num("length"),
          breakMinutes: num("break"),
          prioritySubject: subject || undefined,
        };
      } else if (kind === "block") {
        const end = minute(str("end"));
        if (end <= minute(start))
          throw Error("Choose an end after the start. Use 24:00 for midnight.");
        item = {
          ...common,
          ...block,
          title,
          kind,
          date: chosen,
          time: start,
          minutes: end - minute(start),
          category: str("category") as Item<"block">["category"],
        };
      } else if (kind === "milestone") {
        item = {
          ...common,
          ...goal,
          title,
          kind,
          date: chosen,
          subject: subject || undefined,
          topicIds: selected,
          notes: str("notes") || undefined,
        };
      } else {
        if (
          moved &&
          !confirm("Move this task and clear its old time and lock?")
        )
          return;
        if (start && (!chosen || minute(start) + num("slot") > 1440))
          throw Error("Choose a date and a slot ending by midnight.");
        if (data.has("locked") && !start)
          throw Error("Set a time before locking a task.");
        if (Boolean(start) !== Boolean(str("slot")))
          throw Error("Enter both start and slot minutes or leave both blank.");
        item = {
          ...common,
          ...(task && moved ? movePlan(task, chosen) : task),
          title,
          kind,
          date: chosen || undefined,
          subject: subject || undefined,
          topic: topic || undefined,
          priority: str("priority") as Item<"task">["priority"],
          minutes: num("estimate") || undefined,
          purpose: correctionId
            ? "Practicing"
            : (str("purpose") as Item<"task">["purpose"]),
          startMinute: start ? minute(start) : undefined,
          slotMinutes: num("slot") || undefined,
          locked: data.has("locked"),
          assessment: correctionId,
        };
      }
      await save(item, entry ?? null);
      setReceipt(itemSchema.parse(item));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const endField = (end?: number) => (
    <label>
      End (HH:mm)
      <input
        name="end"
        required
        pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00"
        placeholder="24:00"
        defaultValue={end ? clock(end) : ""}
      />
    </label>
  );
  return (
    <StudyDialog
      title={(entry ? "Edit " : "Add ") + labels[kind]}
      close={close}
      busy={busy}
    >
      {receipt ? (
        <p role="status">Saved. Waiting for the updated agenda…</p>
      ) : (
        <form className="sf-form" onSubmit={submit}>
          {kind !== "plannerDay" && (
            <>
              <label>
                {kind === "task" ? "Study title" : "Title"}
                <input
                  name="title"
                  required
                  maxLength={200}
                  {...(kind === "task"
                    ? {
                        value: studyTitle,
                        onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                          setTitle(e.target.value),
                      }
                    : {
                        defaultValue:
                          block?.title ?? goal?.title ?? seed?.title,
                      })}
                />
              </label>
              {kind === "task" ? (
                <small>{chosen ? pretty(chosen) : "Undated"}</small>
              ) : (
                <label>
                  Date
                  <input
                    type="date"
                    required
                    value={chosen}
                    disabled={!!linked}
                    onChange={(e) => setChosen(e.target.value)}
                  />
                </label>
              )}{" "}
            </>
          )}
          {kind === "plannerDay" && (
            <>
              <p>
                {pretty(date)} · Set a window and a focus budget. Use zero for a
                rest day.
              </p>
              {previous && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setCopy(previous);
                    setSuggestion(undefined);
                    setSubject(previous.prioritySubject ?? "");
                  }}
                >
                  Copy previous day's availability
                </button>
              )}
              <div className="sf-fields" key={copy?.id}>
                <label>
                  Start
                  <input
                    type="time"
                    name="start"
                    required
                    defaultValue={clock(
                      suggestion?.startMinute ?? copy?.startMinute ?? 360,
                    )}
                  />
                </label>
                {endField(suggestion?.endMinute ?? copy?.endMinute ?? 1350)}
                <label>
                  Focus budget (min)
                  <input
                    type="number"
                    name="budget"
                    required
                    min={0}
                    max={1440}
                    defaultValue={
                      suggestion?.focusBudgetMinutes ??
                      copy?.focusBudgetMinutes ??
                      (suggestion
                        ? ""
                        : Math.min(prefs.dailyTargetMinutes, 990) || "")
                    }
                  />
                </label>
                <label>
                  Block length (min)
                  <input
                    type="number"
                    name="length"
                    required
                    min={15}
                    max={120}
                    defaultValue={copy?.blockMinutes ?? 60}
                  />
                </label>
                <label>
                  Break (min)
                  <input
                    type="number"
                    name="break"
                    required
                    min={0}
                    max={30}
                    defaultValue={copy?.breakMinutes ?? 5}
                  />
                </label>
              </div>
            </>
          )}
          {kind !== "block" && (
            <label>
              {kind === "plannerDay" ? "Priority subject" : "Subject"}
              <select
                value={subject}
                disabled={!!correctionId}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setSelected([]);
                  setTopic("");
                }}
              >
                <option value="">None</option>
                {itemsOf(items, "subject").map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === "milestone" && (
            <>
              {subject && (
                <TopicPicker
                  subject={subject}
                  topics={topics}
                  selected={selected}
                  setSelected={setSelected}
                />
              )}
              <label>
                Notes
                <textarea
                  name="notes"
                  maxLength={500}
                  defaultValue={goal?.notes}
                />
              </label>
            </>
          )}
          {kind === "block" && (
            <div className="sf-fields">
              <label>
                Category
                <select
                  name="category"
                  defaultValue={block?.category ?? (block ? "study" : "school")}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Start
                <input
                  type="time"
                  name="start"
                  required
                  defaultValue={block?.time}
                />
              </label>
              {endField(block ? minute(block.time) + block.minutes : undefined)}
            </div>
          )}
          {kind === "task" && (
            <>
              {subject && !correctionId && (
                <SingleTopic
                  key={subject}
                  subject={subject}
                  topics={topics}
                  value={topic}
                  onChange={(id) => {
                    setTopic(id);
                    if (!studyTitle.trim())
                      setTitle(topics.byId.get(id)?.title ?? "");
                  }}
                />
              )}
              <div className="actions">
                {[30, 60, 90, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="secondary"
                    aria-pressed={estimate === String(m)}
                    onClick={() =>
                      setEstimate(estimate === String(m) ? "" : String(m))
                    }
                  >
                    {m} min
                  </button>
                ))}
                <label>
                  Estimate (min)
                  <input
                    type="number"
                    name="estimate"
                    min={1}
                    max={1440}
                    placeholder="Optional"
                    value={estimate}
                    onChange={(e) => setEstimate(e.target.value)}
                  />
                </label>
              </div>
              <details
                open={!!task || !!assessment || draft.schedule || undefined}
              >
                <summary>Advanced · purpose, priority, date & time</summary>{" "}
                <label>
                  Date (optional)
                  <input
                    type="date"

                    value={chosen}
                    disabled={!!linked}
                    onChange={(e) => setChosen(e.target.value)}
                  />
                </label>
                <p>
                  Estimate is the work expected. A slot reserves time in your
                  day.
                </p>
                <div className="sf-fields">
                  {!correctionId && (
                    <label>
                      Purpose
                      <select
                        name="purpose"
                        defaultValue={
                          task?.purpose ??
                          (assessment ? "Practicing" : undefined)
                        }
                      >
                        {PURPOSES.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Priority
                    <select
                      name="priority"
                      defaultValue={task?.priority ?? "Normal"}
                    >
                      {["High", "Normal", "Low"].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {linked ? (
                  <p>Time is set by the linked commitment.</p>
                ) : (
                  <div className="sf-fields" key={String(moved)}>
                    <label>
                      {draft.schedule ? "Start" : "Start (optional)"}
                      <input
                        type="time"
                        name="start"
                        required={draft.schedule}
                        defaultValue={
                          !moved && task?.startMinute !== undefined
                            ? clock(task.startMinute)
                            : draft.slot
                              ? clock(draft.slot.start)
                              : ""
                        }
                      />
                    </label>
                    <label>
                      Slot minutes
                      <input
                        name="slot"
                        required={draft.schedule}
                        type="number"
                        min={1}
                        max={1440}
                        defaultValue={
                          moved
                            ? ""
                            : (task?.slotMinutes ??
                              (draft.slot && draft.slot.end - draft.slot.start))
                        }
                      />
                    </label>
                    <label className="sf-inline">
                      <input
                        name="locked"
                        type="checkbox"
                        defaultChecked={!moved && task?.locked}
                      />
                      Lock time
                    </label>
                  </div>
                )}
              </details>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : "Save " + labels[kind]}
            </button>
            {entry && (
              <button
                type="button"
                disabled={busy || !!linked}
                className="secondary"
                onClick={async () => {
                  if (!confirm("Remove this " + labels[kind] + "?")) return;
                  setBusy(true);
                  try {
                    await remove([entry.id]);
                    close();
                  } catch (e) {
                    setError(String(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Remove
              </button>
            )}
          </div>
        </form>
      )}
    </StudyDialog>
  );
}
function Preview({ date, close }: { date: string; close: () => void }) {
  const { items, applyPlan, topics, lessons, prefs, sync, useTimer } =
    useWorkspace();
  const active = useTimer((s) => s.active);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [include, setInclude] = useState(true);
  const [excluded, setExcluded] = useState<string[]>([]);
  function generate(suggest: boolean, skip: string[]) {
    const ranked = suggest
      ? rankAcademicWork(items, topics, lessons, prefs, date)
      : [];
    const proposal = proposeReplan({
      date,
      now: new Date(),
      items,
      ranked,
      excluded: skip,
      activeId: active?.planId ?? active?.task,
    });
    return {
      ...proposal,
      changes: proposal.rows.map((r) =>
        r.reason ? { ...r.task, ...makeBase() } : r.task,
      ),
      baselines: planBaselines(
        items,
        date,
        proposal.rows.map((r) => r.task),
      ),
    };
  }
  const [plan, setPlan] = useState(() => generate(true, []));
  function refresh(suggest = include, skip = excluded) {
    try {
      setPlan(generate(suggest, skip));
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <StudyDialog title="Preview your day" close={close} busy={busy}>
      <div className="sf-stack">
        <p>
          {plan.actual} min studied · {plan.protectedMinutes} min fixed study ·{" "}
          {plan.capacity} min free
        </p>
        <label className="sf-inline">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => {
              setInclude(e.target.checked);
              setExcluded([]);
              refresh(e.target.checked, []);
            }}
          />
          Include suggested study
        </label>
        {plan.warnings.map((w, i) => (
          <p key={i}>{w}</p>
        ))}
        {plan.rows.map(({ task, reason, before, partial }) => (
          <div className="sf-row ruled" key={task.id}>
            <div>
              <strong>{task.title}</strong>
              <p>
                {reason ??
                  (before === undefined ? "Unscheduled" : clock(before))}{" "}
                →{" "}
                {task.startMinute === undefined
                  ? "Unscheduled"
                  : clock(task.startMinute) + " · " + task.slotMinutes + " min"}
                {partial && " · Partial"}
              </p>
            </div>
            {reason && (
              <button
                className="secondary"
                onClick={() => {
                  const next = [...excluded, task.id];
                  setExcluded(next);
                  refresh(include, next);
                }}
              >
                Exclude
              </button>
            )}
          </div>
        ))}
        <p>
          {plan.changes.length} changes ·{" "}
          {plan.changes.reduce((n, c) => n + (c.slotMinutes ?? 0), 0)} min in
          changed slots · {plan.budget} min budget left
        </p>
        {plan.unscheduled.length > 0 && (
          <details>
            <summary>
              Unscheduled or unchanged ({plan.unscheduled.length})
            </summary>
            {plan.unscheduled.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </details>
        )}
        {active && (
          <Link to="/timer">Finish your current session before applying</Link>
        )}
        {sync !== "Synced" && <p>Preview only until your workspace syncs.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => refresh()}
          >
            Regenerate
          </button>
          <button
            className="primary"
            disabled={
              busy || !!active || !plan.changes.length || sync !== "Synced"
            }
            onClick={async () => {
              setBusy(true);
              try {
                await applyPlan(plan.changes, plan.baselines);
                close();
              } catch (e) {
                setError(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Apply plan
          </button>
        </div>
      </div>
    </StudyDialog>
  );
}
export function Agenda({
  linkedTask,
  linkedOccurrence,
  correction,
  clearCorrection,
  date,
  compact = false,
  toolbar,
  overview,
}: {
  linkedTask?: string;
  linkedOccurrence?: string;
  correction?: Item<"assessment">;
  clearCorrection?: () => void;
  date: string;
  compact?: boolean;
  toolbar?: ReactNode;
  overview?: ReactNode;
}) {
  const {
    items,
    save,
    orderPlan,
    savePreferences,
    useTimer,
    edit: editRecord,
  } = useWorkspace();
  const active = useTimer((s) => !!s.active);
  const today = useToday();
  const focus = useFocusLink();
  const [draft, edit] = useState<Draft>(),
    [preview, setPreview] = useState(false),
    [error, setError] = useState("");
  const [commitment, editCommitment] = useState<{
    activity?: ScheduledActivity & {
      occurrence: NonNullable<ScheduledActivity["occurrence"]>;
    };
    series: boolean;
  }>();
  const [finishCorrection, setFinishCorrection] =
    useState<Item<"assessment">>();
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [board, setBoard] = useState<"work" | "scheduled">("work");
  const addMenu = useRef<HTMLDetailsElement>(null);
  const [dragged, setDragged] = useState<string>();
  const [dropTarget, setDropTarget] = useState<string>();
  const [ordering, setOrdering] = useState(false);
  const preferences = itemsOf(items, "preferences")[0];
  const routine = preferences?.personalRoutine ?? DEFAULT_PERSONAL_ROUTINE;
  const storedDayType = routineDayType(
    date,
    routine,
    preferences?.dayOverrides,
  );
  const [routineDraft, setRoutineDraft] = useState<{
    date: string;
    type: DayType;
  }>();
  const selectedDayType =
    routineDraft?.date === date ? routineDraft.type : storedDayType;
  const [routineBusy, setRoutineBusy] = useState(false);
  const [routineMessage, setRoutineMessage] = useState("");
  const [routineError, setRoutineError] = useState("");
  useEffect(() => {
    setRoutineDraft(undefined);
    setRoutineMessage("");
    setRoutineError("");
    setError("");
  }, [date]);
  const routineView = routineAvailability(items, date, today, selectedDayType);
  const rows = agendaForDay(items, date);
  const occurrenceRow = rows.find(
    ({ item }) => item.kind === "scheduled" && item.id === linkedOccurrence,
  )?.item;
  const requestedCommitment =
    occurrenceRow?.kind === "scheduled" && occurrenceRow.occurrence
      ? {
          activity: { ...occurrenceRow, occurrence: occurrenceRow.occurrence },
          series: false,
        }
      : undefined;
  const commitmentDraft = commitment ?? requestedCommitment;
  function closeCommitment() {
    editCommitment(undefined);
    if (linkedOccurrence) clearCorrection?.();
  }
  const linkedRow =
    linkedTask &&
    rows.find(
      ({ item }) =>
        (item.kind === "task"
          ? item.id
          : item.kind === "block"
            ? item.task
            : undefined) === linkedTask,
    )?.item.id;
  useEffect(() => {
    if (!linkedRow) return;
    const target = document.getElementById("linked-study");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  }, [linkedRow]);
  const tasks = itemsOf(items, "task");
  const correctionTask = tasks.find(
    (task) => task.assessment === correction?.id && task.assessment,
  );
  const assessments = itemsOf(items, "assessment");
  const sessions = itemsOf(items, "session");
  const fixed = itemsOf(items, "block");
  const backlog = tasks.filter(
    (t) =>
      !taskCompleted(t, items) &&
      (!t.date || t.date < date) &&
      !fixed.some((b) => b.task === t.id),
  );
  const availability = dayAvailability(items, date);
  const hasDayOverride = preferences?.dayOverrides?.[date] !== undefined;
  async function saveDayType(
    change: { type: "clear" } | { type: "set"; dayType: DayType },
  ) {
    if (routineBusy) return;
    setRoutineBusy(true);
    setRoutineMessage("");
    setRoutineError("");
    const latest = preferences;
    const base = latest ?? defaultPreferences(items);
    const defaultDay = routineDayType(
      date,
      latest?.personalRoutine ?? DEFAULT_PERSONAL_ROUTINE,
    );
    const dayOverrides = { ...(latest?.dayOverrides ?? {}) };
    const next = change.type === "clear" ? defaultDay : change.dayType;
    const clearing = change.type === "clear" || next === defaultDay;
    if (clearing) delete dayOverrides[date];
    else dayOverrides[date] = next;
    try {
      const updated = {
        ...base,
        created: latest?.created ?? new Date().toISOString(),
        dayOverrides:
          Object.keys(dayOverrides).length > 0 ? dayOverrides : undefined,
      };
      await savePreferences(updated, latest ?? null);
      setRoutineDraft((draft) => (draft?.date === date ? undefined : draft));
      setRoutineMessage(
        clearing
          ? "Day override cleared. Confirmed availability and scheduled activities were kept."
          : "Day type saved. Confirmed availability and scheduled activities were kept.",
      );
    } catch (failure) {
      setRoutineError(
        failure instanceof Error ? failure.message : String(failure),
      );
    } finally {
      setRoutineBusy(false);
    }
  }
  const planned = rows.reduce(
    (n, r) => n + (r.study && r.slot ? r.slot.end - r.slot.start : 0),
    0,
  );
  const actual = independentSecondsForDay(items, date);
  const allocations = rows.flatMap((r) =>
    r.study && r.slot
      ? [
          {
            name: subjectGroup(
              r.item.kind === "scheduled"
                ? r.item.subject
                : focusPlan(r.item, items).subject,
            ),
            minutes: r.slot.end - r.slot.start,
          },
        ]
      : [],
  );
  const untimed = rows.flatMap((r) =>
    r.item.kind === "task" && !r.slot ? [r.item] : [],
  );
  async function reorder(index: number, target: number) {
    if (
      ordering ||
      index < 0 ||
      target < 0 ||
      target >= untimed.length ||
      index === target
    )
      return;
    const ordered = [...untimed];
    ordered.splice(target, 0, ...ordered.splice(index, 1));
    setOrdering(true);
    setError("");
    try {
      await orderPlan(ordered);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setOrdering(false);
    }
  }
  const timed = rows.filter((entry) => entry.slot);
  const untimedRows = rows.filter((entry) => !entry.slot);
  const dayEnd = timed.reduce(
    (end, entry) => Math.max(end, entry.slot!.end),
    0,
  );
  const routineMarkers =
    date >= today &&
    (storedDayType === "school" || !!preferences?.personalRoutine);
  const showWake =
    routineMarkers &&
    timed.length > 0 &&
    routine.wakeMinute < timed[0].slot!.start;
  const showBedtime =
    routineMarkers &&
    routine.bedtimeMinute >= dayEnd &&
    !timed.some(
      ({ item }) => item.kind === "block" && item.category === "sleep",
    );
  const available =
    availability &&
    availableSlots(
      { start: availability.startMinute, end: availability.endMinute },
      timed.flatMap(({ slot }) => (slot ? [slot] : [])),
    );
  const gap = available?.find(({ start, end }) => end - start >= 15);
  const gapIndex = gap
    ? timed.findIndex(({ slot }) => slot!.start >= gap.end)
    : -1;
  const remainingBudget =
    availability &&
    Math.max(
      0,
      Math.min(
        availability.focusBudgetMinutes -
          Math.max(Math.floor(actual / 60), planned),
        available?.reduce((total, slot) => total + slot.end - slot.start, 0) ??
          0,
      ),
    );
  function openReplan() {
    if (availability) setPreview(true);
    else setAvailabilityOpen(true);
  }
  function row({ item, slot, study }: (typeof rows)[number]) {
    const timeConflict =
      slot &&
      (slot.end > 1440 ||
        rows.some((r) => r.item !== item && r.slot && overlaps(slot, r.slot)));
    if (item.kind === "scheduled") {
      const occurrence = item.occurrence;
      const group = subjectGroup(item.subject);
      const Icon =
        item.activity === "school"
          ? School
          : item.activity === "revision"
            ? RefreshCw
            : item.activity === "exam" || item.activity === "paper"
              ? ClipboardList
              : BookOpen;
      const assessment = assessments.find(
        (entry) => entry.occurrence === item.id,
      );
      return (
        <article
          className="agendaLine"
          data-ink={group === "Other" ? "commitment" : group}
          data-activity={item.activity}
          tabIndex={!compact ? -1 : undefined}
          id={`planner-row-${item.id}`}
          key={item.id}
          style={
            {
              "--marker": palette[subjectGroup(item.subject)],
            } as React.CSSProperties
          }
        >
          <span>
            {!compact && slot
              ? clock(slot.start)
              : item.activity === "revision"
                ? "Due " + pretty(item.date, { month: "short", day: "numeric" })
                : slot
                  ? clock(slot.start) + " – " + clock(slot.end)
                  : item.startMinute !== undefined
                    ? clock(item.startMinute) + " · duration unknown"
                    : item.durationMinutes
                      ? duration(item.durationMinutes)
                      : "Time unknown"}
          </span>
          <div className="highlight">
            {!compact && <Icon className="plannerRowIcon" aria-hidden="true" />}
            <div>
              {compact && <strong>{activityLabels[item.activity]}</strong>}
              <p>
                {!compact && item.id === "routine-school-" + date
                  ? "School & Travel"
                  : item.title}
              </p>
              {!compact && (
                <small>
                  {slot
                    ? clock(slot.start) + " – " + clock(slot.end)
                    : item.durationMinutes
                      ? "≈ " + duration(item.durationMinutes)
                      : activityLabels[item.activity]}
                </small>
              )}
              {occurrence && (
                <small>{occurrenceStatus(item, assessment)}</small>
              )}
              {item.hint && (
                <p>
                  <small>{item.hint}</small>
                </p>
              )}
              {item.note && (
                <p>
                  <small>{item.note}</small>
                </p>
              )}
              {timeConflict && (
                <p>
                  <small>Check conflicting time</small>
                </p>
              )}
            </div>
            {!compact && occurrence && (
              <button
                aria-label={"Edit " + item.title}
                onClick={() =>
                  editCommitment({
                    activity: { ...item, occurrence },
                    series: false,
                  })
                }
              >
                <Pencil size={16} />
              </button>
            )}
            {!compact && item.source?.kind === "event" && (
              <button
                aria-label={"Edit " + item.title}
                onClick={() => editRecord("event", {}, item.source)}
              >
                <Pencil size={16} />
              </button>
            )}
            {!compact && item.source?.kind === "exam" && (
              <Link
                to={
                  "/syllabus/" + item.source.subject + "?exam=" + item.source.id
                }
              >
                Exam scope
              </Link>
            )}
            {item.source?.kind === "topic" && (
              <Link
                to={
                  "/syllabus/" +
                  item.source.subject +
                  "?topic=" +
                  item.source.id
                }
              >
                Open topic
              </Link>
            )}
          </div>
        </article>
      );
    }
    const task =
      item.kind === "task" ? item : tasks.find((t) => t.id === item.task);
    const subject = itemsOf(items, "subject").find(
      (s) => s.id === (item.subject ?? task?.subject),
    );
    const color = study ? palette[subjectGroup(subject?.id)] : "#91AB91";
    const conflict =
      timeConflict ||
      (item.kind === "block" && item.task && task?.date !== date);
    const linkedAssessment = task?.assessment
      ? assessments.find((entry) => entry.id === task.assessment)
      : undefined;
    const completed = task && taskCompleted(task, items);
    const index = task ? untimed.indexOf(task) : -1;
    const remaining = task && remainingTaskMinutes(task, sessions);
    const group = subjectGroup(subject?.id);
    const Icon = study
      ? {
          Chemistry: FlaskConical,
          Maths: Sigma,
          Physics: Atom,
          Other: BookOpen,
        }[group]
      : item.kind === "block" && item.category === "school"
        ? School
        : item.kind === "block" &&
            (item.category === "rest" || item.category === "sleep")
          ? Moon
          : CalendarDays;
    const draggable = !compact && index >= 0 && untimed.length > 1 && !ordering;
    return (
      <article
        className="agendaLine"
        data-ink={study ? group : "commitment"}
        data-drop-target={dropTarget === item.id || undefined}
        draggable={draggable || undefined}
        onDragStart={
          draggable
            ? (event) => {
                event.dataTransfer.setData("text/plain", item.id);
                event.dataTransfer.effectAllowed = "move";
                setDragged(item.id);
              }
            : undefined
        }
        onDragOver={
          draggable && dragged && dragged !== item.id
            ? (event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDropTarget(item.id);
              }
            : undefined
        }
        onDragLeave={() =>
          setDropTarget((target) => (target === item.id ? undefined : target))
        }
        onDragEnd={() => {
          setDragged(undefined);
          setDropTarget(undefined);
        }}
        onDrop={
          draggable && dragged
            ? (event) => {
                event.preventDefault();
                void reorder(
                  untimed.findIndex((entry) => entry.id === dragged),
                  index,
                );
                setDragged(undefined);
                setDropTarget(undefined);
              }
            : undefined
        }
        id={item.id === linkedRow ? "linked-study" : `planner-row-${item.id}`}
        tabIndex={!compact ? -1 : undefined}
        aria-label={item.id === linkedRow ? task?.title : undefined}
        key={item.id}
        style={{ "--marker": color } as React.CSSProperties}
      >
        <span>
          {slot
            ? compact
              ? clock(slot.start) + " – " + clock(slot.end)
              : clock(slot.start)
            : task?.minutes
              ? duration(task.minutes)
              : "Any time"}
        </span>
        <div className="highlight">
          {!compact && draggable && (
            <GripVertical className="plannerGrip" aria-hidden="true" />
          )}
          {!compact && <Icon className="plannerRowIcon" aria-hidden="true" />}
          {compact && task && !linkedAssessment && (
            <input
              aria-label={task.title}
              type="checkbox"
              checked={!!task.completed}
              onChange={() =>
                save(
                  {
                    ...task,
                    completed: task.completed
                      ? undefined
                      : new Date().toISOString(),
                  },
                  task,
                ).catch((e) => setError(String(e)))
              }
            />
          )}
          <div>
            {compact && (
              <strong>
                {subject?.title ??
                  (study
                    ? (task?.purpose ?? "Study")
                    : item.kind === "block"
                      ? item.category
                      : "")}
              </strong>
            )}
            <p className={completed ? "line-through" : ""}>
              {!compact &&
                slot &&
                subject &&
                !item.title
                  .toLowerCase()
                  .includes(subject.title.toLowerCase()) && (
                  <>{subject.title} · </>
                )}
              {item.title}
            </p>
            {!compact && (
              <small>
                {slot
                  ? `${clock(slot.start)} – ${clock(slot.end)}${study ? ` · ${slot.end - slot.start} min` : ""}`
                  : remaining
                    ? "≈ " + duration(remaining)
                    : task?.minutes
                      ? "≈ " + duration(task.minutes)
                      : "No estimate"}
              </small>
            )}
            {conflict && <small>Check conflicting time or link</small>}
            {task?.locked && <small>Locked · </small>}
            {task?.purpose === "Revising" && subject && (
              <small>Revision · </small>
            )}
            {remaining === 0 && !completed && (
              <small>Estimate reached · review task</small>
            )}
            {task?.carriedFrom && <small>From {task.carriedFrom}</small>}
            {linkedAssessment && (
              <p>
                <Link
                  to={
                    "/progress?tab=assessments#assessment-" +
                    linkedAssessment.id
                  }
                >
                  Paper result
                </Link>
              </p>
            )}
          </div>
          {study && !completed && (
            <button
              aria-label={
                (active
                  ? "View timer · "
                  : item.subject || task?.subject
                    ? "Study "
                    : "Choose subject · ") + item.title
              }
              onClick={() => focus(focusPlan(item, items))}
            >
              <Play size={16} />
            </button>
          )}
          {linkedAssessment && !completed && (
            <button
              type="button"
              className="secondary"
              onClick={() => setFinishCorrection(linkedAssessment)}
            >
              Finish correction
            </button>
          )}
          {!compact && (
            <button
              aria-label={"Edit " + item.title}
              onClick={() => edit({ kind: item.kind, entry: item })}
            >
              <Pencil size={16} />
            </button>
          )}
          {!compact && task && !linkedAssessment && (
            <input
              aria-label={task.title}
              type="checkbox"
              checked={!!task.completed}
              onChange={() =>
                save(
                  {
                    ...task,
                    completed: task.completed
                      ? undefined
                      : new Date().toISOString(),
                  },
                  task,
                ).catch((failure) => setError(String(failure)))
              }
            />
          )}
          {!compact && index >= 0 && untimed.length > 1 && (
            <div className="plannerOrder">
              <button
                aria-label={"Move up " + item.title}
                disabled={ordering || !index}
                onClick={() => void reorder(index, index - 1)}
              >
                <ArrowUp size={15} />
              </button>
              <button
                aria-label={"Move down " + item.title}
                disabled={ordering || index === untimed.length - 1}
                onClick={() => void reorder(index, index + 1)}
              >
                <ArrowDown size={15} />
              </button>
            </div>
          )}
        </div>
      </article>
    );
  }
  const addStudyBlock = (
    <button
      className="plannerAddSlot"
      onClick={() =>
        edit({
          kind: "task",
          schedule: true,
          slot: gap && {
            start: gap.start,
            end: Math.min(
              gap.end,
              gap.start + (availability?.blockMinutes ?? 60),
            ),
          },
        })
      }
    >
      <Plus size={20} /> Add a study block
    </button>
  );
  return (
    <>
      {!compact && (
        <div className="plannerToolbar">
          {toolbar}
          <div className="plannerToolbarActions">
            {date >= today && (
              <button className="plannerPill" onClick={openReplan}>
                <RefreshCw size={22} /> Replan
              </button>
            )}
            <details
              ref={addMenu}
              className="plannerAddMenu"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && event.currentTarget.open) {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary className="plannerPrimary">
                <Plus size={24} /> Add <ChevronDown size={18} />
              </summary>
              <div
                role="group"
                aria-label="Add to planner"
                onClick={() => {
                  if (addMenu.current) {
                    addMenu.current.open = false;
                    addMenu.current.querySelector("summary")?.focus();
                  }
                }}
              >
                <button onClick={() => edit({ kind: "task" })}>Study</button>
                <button onClick={() => edit({ kind: "block" })}>
                  Commitment
                </button>
                <button onClick={() => editCommitment({ series: true })}>
                  Recurring academic commitment
                </button>
                <button onClick={() => edit({ kind: "milestone" })}>
                  Milestone
                </button>
                <button onClick={() => setAvailabilityOpen(true)}>
                  Study availability
                </button>
              </div>
            </details>
          </div>
        </div>
      )}
      <div id="plan" className={compact ? "" : "plannerDayLayout"}>
        {overview}
        {compact ? (
          <section className="sf-stack">
            <div className="sf-row">
              <h2>Today’s agenda</h2>
              <Link to={"/planner?date=" + date}>Edit plan</Link>
            </div>
            <small>
              {
                tasks.filter(
                  (task) => task.date === date && taskCompleted(task, items),
                ).length
              }{" "}
              completed ·{" "}
              {
                tasks.filter(
                  (task) => task.date === date && !taskCompleted(task, items),
                ).length
              }{" "}
              remaining
            </small>
            {timed.map(row)}
            {untimedRows.length > 0 && (
              <>
                <h3>Unscheduled</h3>
                {untimedRows.map(row)}
              </>
            )}
            <details className="plannerAddMenu">
              <summary className="secondary">
                Add <span aria-hidden="true">＋</span>
              </summary>
              <div role="group" aria-label="Add to planner">
                <button onClick={() => edit({ kind: "task" })}>Study</button>
              </div>
            </details>
          </section>
        ) : (
          <>
            <section
              className="plannerPaper plannerTimeline"
              aria-labelledby="planner-day-heading"
            >
              <header>
                <h2 id="planner-day-heading">
                  {pretty(date, { weekday: "long" })},{" "}
                  {pretty(date, { day: "numeric", month: "long" })}
                </h2>
                <button
                  className="plannerAvailability"
                  id="planner-availability"
                  onClick={() => setAvailabilityOpen(true)}
                  aria-label="Study time and availability"
                >
                  <Clock3 size={18} />
                  {remainingBudget === undefined ? (
                    "Set availability"
                  ) : (
                    <>
                      Available <b>{duration(remainingBudget)}</b>
                    </>
                  )}
                </button>
              </header>
              {error && <p role="alert">{error}</p>}
              <div className="plannerTimelineRows">
                {showWake && (
                  <div className="plannerEndTime">
                    <span>{clock(routine.wakeMinute)}</span>
                    <i />
                  </div>
                )}
                {timed.length > 0 ? (
                  <>
                    {timed.map((entry, index) => (
                      <div className="plannerTimelineEntry" key={entry.item.id}>
                        {gapIndex === index && addStudyBlock}
                        {row(entry)}
                      </div>
                    ))}
                    {gapIndex < 0 && addStudyBlock}
                    {(!showBedtime || routine.bedtimeMinute > dayEnd) && (
                      <div className="plannerEndTime">
                        <span>{clock(dayEnd)}</span>
                        <i />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="plannerEmpty">No timed plans for this day.</p>
                    {addStudyBlock}
                  </>
                )}
                {showBedtime && (
                  <div
                    className="agendaLine plannerBedtime"
                    data-ink="commitment"
                  >
                    <span>{clock(routine.bedtimeMinute)}</span>
                    <div className="highlight">
                      <Moon className="plannerRowIcon" aria-hidden="true" />
                      <div>
                        <p>Wind down</p>
                        <small>Routine bedtime</small>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
            <section
              className="plannerPaper plannerBoard"
              aria-label="Planning board"
            >
              <div
                className="plannerBoardTabs"
                role="group"
                aria-label="Planning board view"
              >
                <button
                  aria-pressed={board === "work"}
                  onClick={() => setBoard("work")}
                >
                  <ClipboardList size={23} /> Work to plan
                </button>
                <button
                  aria-pressed={board === "scheduled"}
                  onClick={() => setBoard("scheduled")}
                >
                  <CalendarDays size={23} /> Scheduled ({timed.length})
                </button>
              </div>
              {board === "work" ? (
                <div className="plannerBoardList">
                  {untimedRows.map(row)}
                  {backlog.map((task) => (
                    <article
                      className="plannerCarry"
                      key={task.id}
                      data-ink={subjectGroup(task.subject)}
                    >
                      <ClipboardList
                        className="plannerRowIcon"
                        aria-hidden="true"
                      />
                      <div>
                        <button
                          className="plannerCarryTitle"
                          onClick={() => edit({ kind: "task", entry: task })}
                        >
                          {task.title}
                        </button>
                        <small>
                          {task.date
                            ? "From " +
                              pretty(task.date, {
                                day: "numeric",
                                month: "short",
                              })
                            : "Undated"}
                          {task.minutes ? " · ≈ " + duration(task.minutes) : ""}
                        </small>
                      </div>
                      <button
                        className="plannerIcon"
                        aria-label={"Move here: " + task.title}
                        title="Move to this day"
                        onClick={() => {
                          if (
                            confirm(
                              "Move to " +
                                date +
                                " and clear any old slot and lock?",
                            )
                          )
                            save(movePlan(task, date), task).catch((failure) =>
                              setError(String(failure)),
                            );
                        }}
                      >
                        <CalendarDays size={18} />
                      </button>
                    </article>
                  ))}
                  {!untimedRows.length && !backlog.length && (
                    <p className="plannerEmpty">
                      You’re caught up. Add study to plan it here.
                    </p>
                  )}
                </div>
              ) : (
                <div className="plannerBoardList">
                  {timed.map(({ item, slot }) => (
                    <button
                      className="plannerScheduledLink"
                      key={item.id}
                      onClick={() => {
                        const target = document.getElementById(
                          item.id === linkedRow
                            ? "linked-study"
                            : `planner-row-${item.id}`,
                        );
                        target?.focus({ preventScroll: true });
                        target?.scrollIntoView({ block: "center" });
                      }}
                    >
                      <Clock3 size={18} />
                      <span>
                        <strong>{item.title}</strong>
                        <small>
                          {clock(slot!.start)} – {clock(slot!.end)}
                        </small>
                      </span>
                      <ChevronRight size={17} />
                    </button>
                  ))}
                  {!timed.length && (
                    <p className="plannerEmpty">
                      Scheduled work appears here when it has a time.
                    </p>
                  )}
                </div>
              )}
              {date >= today && (
                <button className="plannerSuggest" onClick={openReplan}>
                  <Sparkles size={28} />
                  <span>
                    Suggest a plan <small>Arrange these into your day</small>
                  </span>
                </button>
              )}
            </section>
          </>
        )}
      </div>
      {availabilityOpen && (
        <StudyDialog
          title="Study time"
          close={() => setAvailabilityOpen(false)}
          busy={routineBusy}
        >
          <section className="budget sf-stack">
            <p>
              {duration(planned)} planned · {formatDuration(Math.round(actual))}{" "}
              studied
            </p>
            {!compact && planned > 0 && (
              <>
                <div className="allocation">
                  {allocations.map(({ name, minutes }, i) => (
                    <span
                      key={i}
                      style={{
                        width: (minutes / planned) * 100 + "%",
                        background: palette[name],
                      }}
                    />
                  ))}
                </div>
                {[...new Set(allocations.map((a) => a.name))].map((name) => (
                  <div className="sf-row" key={name}>
                    <span>
                      <i
                        className="chip"
                        style={{ background: palette[name] }}
                      />
                      {name}
                    </span>
                    <b>
                      {duration(
                        allocations
                          .filter((a) => a.name === name)
                          .reduce((n, a) => n + a.minutes, 0),
                      )}
                    </b>
                  </div>
                ))}
              </>
            )}
            {availability ? (
              <>
                <strong>
                  {availability.focusBudgetMinutes
                    ? duration(availability.focusBudgetMinutes) + " budget"
                    : "Rest day · 0 min available"}{" "}
                  · {clock(availability.startMinute)} –{" "}
                  {clock(availability.endMinute)}
                </strong>
                {availability.focusBudgetMinutes > 0 && (
                  <progress
                    value={Math.min(
                      actual,
                      availability.focusBudgetMinutes * 60,
                    )}
                    max={availability.focusBudgetMinutes * 60}
                  />
                )}
                <small>
                  {availability.blockMinutes} min blocks ·{" "}
                  {availability.breakMinutes} min breaks
                </small>
              </>
            ) : (
              <p>
                Replan needs your available hours. You can add study without
                them.
              </p>
            )}
            <div className="actions">
              <button
                className="secondary"
                onClick={() =>
                  edit({ kind: "plannerDay", entry: availability })
                }
              >
                {availability ? "Edit availability" : "Set availability"}
              </button>
              {date >= today && (
                <button
                  className="secondary"
                  onClick={() =>
                    availability
                      ? setPreview(true)
                      : edit({ kind: "plannerDay" })
                  }
                >
                  <RefreshCw size={15} />
                  Replan {date === today ? "today" : "day"}
                </button>
              )}
            </div>
            {!compact && (
              <section
                className="panel inset sf-stack"
                aria-label="Routine availability"
              >
                <h2>{pretty(date)} · Personal routine</h2>
                <label>
                  Day type
                  <select
                    value={selectedDayType}
                    disabled={date < today || routineBusy}
                    onChange={(event) => {
                      setRoutineDraft({
                        date,
                        type: event.target.value as DayType,
                      });
                      setRoutineMessage("");
                    }}
                  >
                    {Object.entries(dayTypeLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {date < today ? (
                  <p>Past dates are not inferred from today’s routine.</p>
                ) : (
                  <div className="actions">
                    <button
                      className="secondary"
                      disabled={
                        routineBusy || selectedDayType === storedDayType
                      }
                      onClick={() =>
                        void saveDayType({
                          type: "set",
                          dayType: selectedDayType,
                        })
                      }
                    >
                      {routineBusy ? "Saving…" : "Save day type"}
                    </button>
                    {hasDayOverride && (
                      <button
                        className="secondary"
                        disabled={routineBusy}
                        onClick={() => void saveDayType({ type: "clear" })}
                      >
                        Use routine default
                      </button>
                    )}
                  </div>
                )}
                {routineMessage && <p role="status">{routineMessage}</p>}
                {routineError && <p role="alert">{routineError}</p>}
                {routineView.historical ? (
                  <p>
                    Historical availability and attendance remain as recorded.
                  </p>
                ) : routineView.window ? (
                  <>
                    <p>
                      Potential study window: {clock(routineView.window.start)}{" "}
                      – {clock(routineView.window.end)}
                    </p>
                    <p>
                      Available after commitments:{" "}
                      {duration(routineView.freeMinutes ?? 0)}
                    </p>
                    <p>
                      {availability
                        ? `Confirmed daily study budget: ${duration(availability.focusBudgetMinutes)}`
                        : routineView.budgetSuggestion === 0
                          ? "Suggested daily study budget: 0 min"
                          : "Daily study budget: Not yet confirmed"}
                    </p>
                    {availability && (
                      <p>
                        Current confirmed availability remains{" "}
                        {clock(availability.startMinute)} –{" "}
                        {clock(availability.endMinute)}. Applying the routine
                        suggestion requires a separate save.
                      </p>
                    )}
                    {routineView.dayType === "rest" && (
                      <p>Existing scheduled activities stay in the agenda.</p>
                    )}
                    <button
                      className="secondary"
                      disabled={
                        date < today ||
                        routineBusy ||
                        selectedDayType !== storedDayType
                      }
                      onClick={() =>
                        edit({
                          kind: "plannerDay",
                          entry: availability,
                          suggestedAvailability: {
                            startMinute: routineView.window!.start,
                            endMinute: routineView.window!.end,
                            focusBudgetMinutes: routineView.budgetSuggestion,
                          },
                        })
                      }
                    >
                      {availability
                        ? "Apply updated suggestion"
                        : "Use suggested availability"}
                    </button>
                  </>
                ) : (
                  <>
                    {routineView.dayType === "rest" ? (
                      <p>
                        Rest day · 0 min study budget suggested. No non-school
                        window is assumed.
                      </p>
                    ) : routineView.dayType === "custom" ? (
                      <p>
                        Use the existing manual availability controls for this
                        date.
                      </p>
                    ) : (
                      <p>
                        Availability requires confirmation. Set a non-school
                        study window in Settings or use manual availability.
                      </p>
                    )}
                    {availability && (
                      <p>
                        Current confirmed availability remains{" "}
                        {clock(availability.startMinute)} –{" "}
                        {clock(availability.endMinute)} and is unchanged.
                      </p>
                    )}
                    <button
                      className="secondary"
                      disabled={
                        routineBusy || selectedDayType !== storedDayType
                      }
                      onClick={() =>
                        edit({ kind: "plannerDay", entry: availability })
                      }
                    >
                      {availability
                        ? "Edit availability"
                        : "Set availability manually"}
                    </button>
                  </>
                )}
              </section>
            )}
            {!compact && (
              <>
                {upcomingExams(itemsOf(items, "exam"), today)
                  .filter((exam) => !exam.date)
                  .map((e) => (
                    <Link
                      key={e.id}
                      to={"/syllabus/" + e.subject + "?exam=" + e.id}
                    >
                      {e.title} · {e.date ?? "Date unknown"}
                    </Link>
                  ))}
                <Link to="/syllabus">Manage exam scope</Link>
              </>
            )}
          </section>
        </StudyDialog>
      )}
      {compact && error && <p role="alert">{error}</p>}
      {draft && (
        <EntryForm draft={draft} date={date} close={() => edit(undefined)} />
      )}
      {correction && !correction.correction?.completedOn && (
        <EntryForm
          draft={{
            kind: "task",
            entry: correctionTask,
            assessment: correction,
          }}
          date={date}
          close={() => clearCorrection?.()}
        />
      )}
      {commitmentDraft?.series && (
        <SeriesEditor
          date={commitmentDraft.activity?.occurrence.originalDate ?? date}
          occurrence={commitmentDraft.activity?.occurrence}
          close={closeCommitment}
        />
      )}
      {commitmentDraft?.activity && !commitmentDraft.series && (
        <OccurrenceEditor
          activity={commitmentDraft.activity}
          editSeries={() =>
            editCommitment({ ...commitmentDraft, series: true })
          }
          close={closeCommitment}
        />
      )}
      {finishCorrection && (
        <CorrectionEditor
          assessment={finishCorrection}
          close={() => setFinishCorrection(undefined)}
        />
      )}
      {preview && <Preview date={date} close={() => setPreview(false)} />}
    </>
  );
}
function Milestones({ date, days }: { date: string; days?: string[] }) {
  const { items, save, topics } = useWorkspace();
  const [draft, edit] = useState<Draft>(),
    [error, setError] = useState("");
  const goals = itemsOf(items, "milestone")
    .filter((g) => !days || days.includes(g.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="sf-stack ruled">
      <div className="sf-row">
        <h2>Milestones</h2>
        <button
          className="secondary"
          onClick={() => edit({ kind: "milestone" })}
        >
          Add milestone
        </button>
      </div>
      {!goals.length && <p>No milestones {days ? "in this period" : "yet"}.</p>}
      {goals.map((g) => (
        <div key={g.id} className="sf-row ruled">
          <div>
            <strong>{g.title}</strong> · {g.date}
            <p>{g.notes}</p>
            {g.topicIds.map((id) => (
              <small key={id}>
                {topics.byId.get(id)?.title ?? id}
                {!topics.leafIds.has(id)
                  ? " (archived or unavailable)"
                  : ""}{" "}
                ·{" "}
              </small>
            ))}
          </div>
          <div className="actions">
            <button
              className="secondary"
              onClick={() =>
                save(
                  {
                    ...g,
                    completed: g.completed
                      ? undefined
                      : new Date().toISOString(),
                  },
                  g,
                ).catch((e) => setError(String(e)))
              }
            >
              {g.completed ? "Reopen" : "Complete"}
            </button>
            <button
              className="secondary"
              onClick={() => edit({ kind: "milestone", entry: g })}
            >
              Edit
            </button>
            <button
              className="secondary"
              onClick={() => edit({ kind: "task", seed: g })}
            >
              Plan study
            </button>
          </div>
        </div>
      ))}
      {!days &&
        itemsOf(items, "goal").map((g) => (
          <p key={g.id}>
            Previous goal · {g.metric} · {g.target}
          </p>
        ))}
      {error && <p role="alert">{error}</p>}
      {draft && (
        <EntryForm draft={draft} date={date} close={() => edit(undefined)} />
      )}
    </section>
  );
}
export function Planner() {
  const today = useToday(),
    { items } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const requestedView = params.get("view");
  const view =
    requestedView &&
    ["day", "week", "ribbon", "month", "goals"].includes(requestedView)
      ? requestedView
      : "day";
  const requestedTask = params.get("task");
  const linkedOccurrence = params.get("occurrence") ?? undefined;
  const recordedOccurrence = itemsOf(items, "occurrence").find(
    (entry) => entry.id === linkedOccurrence,
  );
  const requestedDate = params.get("date");
  const correction = itemsOf(items, "assessment").find(
    (entry) => entry.id === params.get("correction"),
  );
  const linkedDay = requestedTask
    ? itemsOf(items, "task").find((task) => task.id === requestedTask)?.date
    : undefined;
  const date =
    linkedDay ??
    recordedOccurrence?.placement?.date ??
    recordedOccurrence?.originalDate ??
    (requestedDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) &&
    !Number.isNaN(Date.parse(requestedDate)) &&
    new Date(requestedDate).toISOString().slice(0, 10) === requestedDate
      ? requestedDate
      : today);
  function setDate(nextDate: string) {
    const next = new URLSearchParams(params);
    next.set("date", nextDate);
    next.delete("task");
    next.delete("occurrence");
    next.delete("correction");
    setParams(next, { replace: true });
    setShowAllAttention(false);
  }
  const month = view === "month";
  const days = month
    ? monthDays(date.slice(0, 7))
    : Array.from({ length: 7 }, (_, i) => shiftDay(weekStart(date), i));
  const rowsByDate = agendaForRange(items, days[0], days.at(-1)!, today);
  const jump = (n: number) =>
    setDate(
      view === "month"
        ? shiftDay(n < 0 ? days[0] : days.at(-1)!, n)
        : shiftDay(date, (view === "day" ? 1 : 7) * n),
    );
  function changeView(nextView: string) {
    const next = new URLSearchParams(params);
    if (nextView === "day") next.delete("view");
    else next.set("view", nextView);
    setParams(next);
  }
  const selectedRows = rowsByDate.get(date) ?? agendaForDay(items, date, today);
  const attention = selectedRows.flatMap(({ item, slot }) => {
    if (item.kind !== "scheduled") return [];
    if (
      slot &&
      selectedRows.some(
        (row) =>
          row.item.id !== item.id && row.slot && overlaps(slot, row.slot),
      )
    )
      return [{ id: item.id, text: `Check timing: ${item.title}` }];
    if (item.startMinute !== undefined && !item.durationMinutes)
      return [{ id: item.id, text: `Confirm duration: ${item.title}` }];
    if (!slot && item.activity !== "revision")
      return [{ id: item.id, text: `Time needs planning: ${item.title}` }];
    return [];
  });
  const availability = dayAvailability(items, date);
  if (!availability && !routineAvailability(items, date, today).historical)
    attention.unshift({
      id: "availability",
      text: "Confirm today’s study availability",
    });
  const [showAllAttention, setShowAllAttention] = useState(false);
  const visibleAttention = showAllAttention ? attention : attention.slice(0, 3);
  const dayName = (d: string) =>
    pretty(d, { weekday: "long", day: "numeric", month: "long" });
  const toolbar = (
    <>
      <div className="switcher" aria-label="Planner view">
        {[
          ["day", "Day"],
          ["week", "Week"],
          ["ribbon", "Ribbon"],
        ].map(([v, label]) => (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => changeView(v)}
          >
            {label}
          </button>
        ))}
        <label className="plannerSecondaryView">
          <Ellipsis size={18} aria-hidden="true" />
          <select
            aria-label="More planner views"
            value={view === "month" || view === "goals" ? view : ""}
            onChange={(event) =>
              event.target.value && changeView(event.target.value)
            }
          >
            <option value="" disabled>
              More
            </option>
            <option value="month">Month</option>
            <option value="goals">Long term</option>
          </select>
        </label>
      </div>
      {view !== "goals" && (
        <div className="plannerDateNav">
          <button
            className="plannerPill"
            aria-label="Previous"
            onClick={() => jump(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <details
            className="plannerDatePicker"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                event.currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary className="plannerPill">
              <CalendarDays size={24} />
              {view === "day"
                ? pretty(date, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })
                : `${pretty(days[0], { month: "short", day: "numeric" })} – ${pretty(days.at(-1)!, { month: "short", day: "numeric" })}`}
              <ChevronDown size={17} />
            </summary>
            <div>
              <label>
                Choose date
                <input
                  aria-label="Choose date"
                  type="date"
                  value={date}
                  onChange={(event) => {
                    if (event.target.value) setDate(event.target.value);
                  }}
                />
              </label>
              <button
                className="plannerPill"
                onClick={(event) => {
                  setDate(today);
                  const menu = event.currentTarget.closest("details");
                  if (menu) {
                    menu.open = false;
                    menu.querySelector("summary")?.focus();
                  }
                }}
              >
                Today
              </button>
            </div>
          </details>
          <button
            className="plannerPill"
            aria-label="Next"
            onClick={() => jump(1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </>
  );
  const overview = (
    <aside className="plannerOverview">
      <section className="plannerPaper">
        <h2>This week</h2>
        <p className="plannerWeekRange">
          {pretty(days[0], { month: "short", day: "numeric" })} –{" "}
          {pretty(days.at(-1)!, { month: "short", day: "numeric" })}
        </p>
        <div className="plannerWeekList">
          {days.map((d) => {
            const dayRows = rowsByDate.get(d) ?? [];
            const mins = dayRows.reduce(
              (n, r) => n + (r.study && r.slot ? r.slot.end - r.slot.start : 0),
              0,
            );
            const budget = dayAvailability(items, d)?.focusBudgetMinutes;
            const ratio =
              budget === undefined
                ? undefined
                : budget > 0
                  ? Math.min(100, (mins / budget) * 100)
                  : 0;
            return (
              <button
                key={d}
                onClick={() => setDate(d)}
                aria-pressed={date === d}
                aria-label={`${dayName(d)}${budget === undefined ? ", availability unconfirmed" : `, ${duration(mins)} planned of ${duration(budget)} available`}`}
              >
                <span>{pretty(d, { weekday: "short" })}</span>
                <i aria-hidden="true">
                  <i style={{ width: `${ratio ?? 0}%` }} />
                </i>
              </button>
            );
          })}
        </div>
      </section>
      <section className="plannerAttention">
        <h2>
          To keep in mind <Pin size={24} aria-hidden="true" />
        </h2>
        {visibleAttention.length ? (
          visibleAttention.map((entry) => (
            <button
              key={entry.id}
              onClick={() =>
                document
                  .getElementById(
                    entry.id === "availability"
                      ? "planner-availability"
                      : `planner-row-${entry.id}`,
                  )
                  ?.focus()
              }
            >
              <span aria-hidden="true" />
              {entry.text}
            </button>
          ))
        ) : (
          <p>All clear for this day.</p>
        )}
        {attention.length > 3 && (
          <button
            className="plannerShowAll"
            onClick={() => setShowAllAttention((value) => !value)}
          >
            {showAllAttention ? "Show less" : "Show all"}
          </button>
        )}
      </section>
      <PlannerBooks />
    </aside>
  );
  return (
    <div className={`plannerExperience planner-${view}`}>
      <Masthead
        title="Planner"
        note="Plan, balance and keep up with your academic work."
        art="study-together"
      />
      {view !== "day" && <div className="plannerToolbar">{toolbar}</div>}
      {view !== "goals" && (
        <>
          {view === "day" && (
            <>
              {requestedTask && !linkedDay && (
                <p role="status">
                  The linked study has no date or is unavailable. Showing
                  today’s agenda.
                </p>
              )}
              <Agenda
                toolbar={toolbar}
                overview={overview}
                date={date}
                correction={correction}
                linkedOccurrence={linkedOccurrence}
                clearCorrection={() => {
                  const next = new URLSearchParams(params);
                  next.delete("correction");
                  next.delete("occurrence");
                  setParams(next, { replace: true });
                }}
                linkedTask={requestedTask ?? undefined}
              />
            </>
          )}
          {(view === "week" || view === "ribbon") && (
            <section
              className={`plannerWeekView ${view}`}
              aria-label={
                view === "week" ? "Week schedule" : "Weekly time ribbon"
              }
            >
              {days.map((d) => {
                const dayRows = rowsByDate.get(d) ?? [];
                const budget = dayAvailability(items, d);
                const work = dayRows.filter((row) => row.slot);
                const busy = work.filter((row) => !row.study);
                const planned = work.filter((row) => row.study);
                const free = budget
                  ? availableSlots(
                      { start: budget.startMinute, end: budget.endMinute },
                      busy.flatMap((row) => (row.slot ? [row.slot] : [])),
                    )
                  : [];
                return (
                  <article key={d} className={date === d ? "is-selected" : ""}>
                    <button
                      className="plannerWeekHeading"
                      onClick={() => {
                        setDate(d);
                        changeView("day");
                      }}
                    >
                      <strong>{pretty(d, { weekday: "short" })}</strong>
                      <span>{+d.slice(-2)}</span>
                    </button>
                    <p className="plannerCapacity">
                      {budget
                        ? `${duration(dayRows.reduce((n, r) => n + (r.study && r.slot ? r.slot.end - r.slot.start : 0), 0))} / ${duration(budget.focusBudgetMinutes)}`
                        : "Availability unconfirmed"}
                    </p>
                    {view === "ribbon" ? (
                      <div
                        className="plannerRibbon"
                        aria-label={`${dayName(d)} time allocation`}
                      >
                        {budget &&
                          free.map((slot, i) => (
                            <span
                              key={i}
                              className="plannerRemaining"
                              title={`Potential availability ${clock(slot.start)} to ${clock(slot.end)}`}
                              style={{
                                left: `${(slot.start / 1440) * 100}%`,
                                width: `${((slot.end - slot.start) / 1440) * 100}%`,
                              }}
                            />
                          ))}
                        {!budget && (
                          <span className="plannerUnknown">
                            Availability unconfirmed
                          </span>
                        )}
                        {busy.map(({ item, slot }) => (
                          <button
                            key={item.id}
                            title={`${clock(slot!.start)}–${clock(slot!.end)} ${item.title}`}
                            style={{
                              left: `${Math.max(0, (slot!.start / 1440) * 100)}%`,
                              width: `${Math.min(100, Math.max(0.7, ((slot!.end - slot!.start) / 1440) * 100))}%`,
                            }}
                            onClick={() => {
                              setDate(d);
                              changeView("day");
                            }}
                          >
                            {item.title}
                          </button>
                        ))}
                        {planned.map(({ item, slot }) => (
                          <button
                            key={item.id}
                            className="planned"
                            title={`${clock(slot!.start)}–${clock(slot!.end)} ${item.title}`}
                            style={{
                              left: `${Math.max(0, (slot!.start / 1440) * 100)}%`,
                              width: `${Math.min(100, Math.max(0.7, ((slot!.end - slot!.start) / 1440) * 100))}%`,
                            }}
                            onClick={() => {
                              setDate(d);
                              changeView("day");
                            }}
                          >
                            {item.title}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="plannerWeekItems">
                        {dayRows.slice(0, 5).map(({ item, slot }) => (
                          <button
                            key={item.id}
                            onClick={() => {
                              setDate(d);
                              changeView("day");
                            }}
                          >
                            <small>
                              {slot ? clock(slot.start) : "Plan time"}
                            </small>
                            <span>{item.title}</span>
                          </button>
                        ))}
                        {dayRows.length > 5 && (
                          <small>+{dayRows.length - 5} more</small>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}
          {month && (
            <div className="dates month">
              {days.map((d, i) => (
                <button
                  key={d}
                  onClick={() => {
                    setDate(d);
                    changeView("day");
                  }}
                  aria-pressed={date === d}
                  style={
                    !i
                      ? {
                          gridColumnStart:
                            1 + ((new Date(d).getUTCDay() + 6) % 7),
                        }
                      : undefined
                  }
                >
                  <span>{pretty(d, { weekday: "short" })}</span>
                  <strong>{+d.slice(-2)}</strong>
                  <small>{(rowsByDate.get(d) ?? []).length} items</small>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {view === "goals" && <Milestones date={date} />}
      {view !== "goals" && (
        <details className="plannerMilestones">
          <summary>Milestones {days.length === 7 ? "this week" : ""}</summary>
          <Milestones date={date} days={days} />
        </details>
      )}
    </div>
  );
}
