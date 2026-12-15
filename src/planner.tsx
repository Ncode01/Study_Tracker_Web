import { useState, useEffect, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  ArrowUp,
  ArrowDown,
  Pencil,
  RefreshCw,
} from "lucide-react";
import {
  itemSchema,
  itemsOf,
  makeBase,
  categories,
  PURPOSES,
  ACTIVITY_TYPES,
  ACTIVITY_TYPE_LABELS,
  type Item,
} from "./domain";
import { type ActivityType } from "./domain";
import { BacklogView } from "./backlog-view";
import { type BacklogItem } from "./backlog";
import { movePlan, recommendations, upcomingExams } from "./al";
import {
  weekStart,
  shiftDay,
  secondsForDay,
  formatDuration,
  dayKey,
} from "./calculations";
import {
  agendaForDay,
  dayAvailability,
  clock,
  minute,
  proposeReplan,
  planBaselines,
  remainingTaskMinutes,
  overlaps,
  minuteOfDayColombo,
} from "./planning";
import { isQualifyingStudyActivity } from "./scheduling";
import { StudyDialog, TopicPicker, useFocusLink, useToday } from "./study-ui";
import { Masthead } from "./notebook-ui";
import { useWorkspace } from "./workspace";
import { subjectGroup, monthDays } from "./notebook-data";
import { palette } from "./pilot";
import { getActivityTopicIds, getActivityType, sameBacklogSource } from "./activity";
import { RecurringCommitments } from "./recurring-commitments";
import { ScheduledAttendanceEditor } from "./scheduled-attendance";
import { StudyPlaylist } from "./planner-playlist";
import { PlannerDay } from "./planner-day";
import { PlannerWeek } from "./planner-week";
import { type ActivityLaunchContext, type DailyAvailability, type ProjectDay, type ProjectWeek } from "./rhythm-contracts";

type Entry = Item<"task" | "block" | "milestone" | "plannerDay">;
type Draft = {
  kind: Entry["kind"];
  entry?: Entry;
  context?: Item<"topic">;
  seed?: Item<"milestone">;
  backlog?: BacklogItem;
  selectedDate?: string;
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
export function focusPlan(item: Item<"task" | "block">, items: Item[]): ActivityLaunchContext {
  const task =
    item.kind === "task"
      ? item
      : itemsOf(items, "task").find((t) => t.id === item.task);
  return {
    track: item.track,
    subject: item.subject ?? task?.subject,
    topicIds: item.topic ? [item.topic] : task?.topicIds ?? (task?.topic ? [task.topic] : []),
    activityType: task ? getActivityType(task) : item.kind === "block" && item.category === "school" ? "school" : item.kind === "block" && item.category === "tuition" ? "live-class" : undefined,
    taskId: task?.id,
    blockId: item.kind === "block" ? item.id : undefined,
    recordingId: task?.recordingId,
    paperPracticeId: task?.paperPracticeId,
    paperStage: task?.paperStage,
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
  const { entry, kind, seed } = draft;
  const day = entry?.kind === "plannerDay" ? entry : undefined;
  const task = entry?.kind === "task" ? entry : undefined;
  const goal = entry?.kind === "milestone" ? entry : undefined;
  const block = entry?.kind === "block" ? entry : undefined;
  const [studyTitle, setTitle] = useState(
    draft.context?.title ?? draft.backlog?.title ?? task?.title ?? "",
  );
  const [estimate, setEstimate] = useState(String(task?.minutes ?? draft.backlog?.estimatedMinutes ?? ""));
  const suggestedPurpose = draft.backlog?.activityType === "revision"
    ? "Revising"
    : draft.backlog?.activityType === "question-practice" || draft.backlog?.activityType === "paper-practice"
      ? "Practicing"
      : "Learning";
  const [activityType, setActivityType] = useState<ActivityType | "">(
    task?.activityType ?? draft.backlog?.activityType ?? (!task ? "self-study" : ""),
  );
  const [activityTypeChanged, setActivityTypeChanged] = useState(false);
  const [subject, setSubject] = useState(
    day?.prioritySubject ??
      task?.subject ??
      draft.backlog?.subject ??
      goal?.subject ??
      draft.context?.subject ??
      seed?.subject ??
      "",
  );
  const [selected, setSelected] = useState<string[]>(goal?.topicIds ?? task?.topicIds ?? (task?.topic ? [task.topic] : draft.context ? [draft.context.id] : draft.backlog?.topicIds.slice(0, 1) ?? []));
  const [selectedChanged, setSelectedChanged] = useState(false);
  const sourceForEdit = task?.backlogSource ?? draft.backlog?.backlogSource;
  const sourceTopic = sourceForEdit?.topicId;
  const sourceSubject = task?.subject ?? draft.backlog?.subject;
  const sourceActivityType = task ? getActivityType(task) : draft.backlog?.activityType;
  const sourceWillDetach = Boolean(sourceForEdit && (
    subject !== (sourceSubject ?? "") ||
    (sourceTopic && !selected.includes(sourceTopic)) ||
    (activityTypeChanged && activityType !== sourceActivityType)
  ));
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
  const previous = dayAvailability(items, shiftDay(date, -1));
  const [chosen, setChosen] = useState(entry ? (entry.date ?? draft.selectedDate ?? "") : (draft.selectedDate ?? date));
  const moved = task && chosen !== (task.date ?? "");
  const linked =
    task && itemsOf(items, "block").some((b) => b.task === task.id);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const str = (key: string) => String(data.get(key) ?? "").trim();
    const num = (key: string) => Number(str(key));
    const common = { ...base, track: "al-2028" as const };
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
        const priorSource = task?.backlogSource ?? draft.backlog?.backlogSource;
        const sourceCompatible = Boolean(priorSource &&
          (task?.subject ?? draft.backlog?.subject) === (subject || undefined) &&
          (!sourceTopic || selected.includes(sourceTopic)) &&
          (!activityTypeChanged || activityType === sourceActivityType));
        item = {
          ...common,
          ...(task && moved ? movePlan(task, chosen) : task),
          title,
          kind,
          date: chosen || undefined,
          subject: subject || undefined,
          topic: selected.length === 1 ? selected[0] : selectedChanged || draft.backlog ? undefined : task?.topic,
          topicIds: (task?.topicIds !== undefined || selectedChanged || draft.backlog) && selected.length ? selected : undefined,
          backlogSource: sourceCompatible ? priorSource : undefined,
          recordingId: activityType === "watch-recording" ? draft.backlog?.recordingId ?? task?.recordingId : undefined,
          paperPracticeId: activityType === "paper-practice" ? task?.paperPracticeId ?? draft.backlog?.paperPracticeId : undefined,
          paperStage: activityType === "paper-practice" ? task?.paperStage ?? draft.backlog?.paperStage : undefined,
          priority: str("priority") as Item<"task">["priority"],
          minutes: num("estimate") || undefined,
          purpose: str("purpose") as Item<"task">["purpose"],
          activityType: activityType || undefined,
          startMinute: start ? minute(start) : undefined,
          slotMinutes: num("slot") || undefined,
          locked: data.has("locked"),
        };
      }
      const candidateSource = item.kind === "task" ? item.backlogSource : undefined;
      if (item.kind === "task" && !entry && candidateSource && items.some((record) =>
        record.kind === "task" && !record.completed &&
        (sameBacklogSource(record.backlogSource, candidateSource) ||
          (candidateSource.kind === "lesson" && record.backlogSource?.kind === "lesson" &&
            record.backlogSource.sourceId === candidateSource.sourceId &&
            Boolean(record.backlogSource.topicId && getActivityTopicIds(record).some((id) => selected.includes(id))))),
      )) throw new Error("An open task already covers this academic source. Open it from the backlog to make changes.");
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
                    defaultValue={clock(copy?.startMinute ?? 360)}
                  />
                </label>
                {endField(copy?.endMinute ?? 1350)}
                <label>
                  Focus budget (min)
                  <input
                    type="number"
                    name="budget"
                    required
                    min={0}
                    max={1440}
                    defaultValue={
                      copy?.focusBudgetMinutes ??
                      (Math.min(prefs.dailyTargetMinutes, 990) || "")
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
                onChange={(e) => {
                  if (kind === "task" && selected.length && !confirm("Changing subject clears the selected topics. Continue?")) return;
                  setSubject(e.target.value);
                  setSelected([]);
                  setSelectedChanged(true);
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
              {subject && <TopicPicker key={subject} subject={subject} topics={topics} selected={selected} setSelected={(ids) => { setSelected(ids); setSelectedChanged(true); }} />}
              {selected.length > 0 && <p className="backlog-topics" role="status">{selected.length} topic{selected.length === 1 ? "" : "s"} selected: {selected.map((id) => topics.byId.get(id)?.title ?? `${id} (unavailable)`).join(" ? ")}</p>}
              {sourceWillDetach && <p className="backlog-topics" role="status">Saving these changes will unlink this activity from its original backlog source.</p>}
              <label>
                Activity type
                <select aria-label="Activity type" value={activityType} onChange={(event) => { setActivityType(event.target.value as ActivityType | ""); setActivityTypeChanged(true); }}>
                  <option value="">Unspecified</option>
                  {ACTIVITY_TYPES.map((type) => <option key={type} value={type}>{ACTIVITY_TYPE_LABELS[type]}</option>)}
                </select>
              </label>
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
              <details open={!!task || undefined}>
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
                  <label>
                    Purpose
                    <select name="purpose" defaultValue={task?.purpose ?? (draft.backlog ? suggestedPurpose : undefined)}>
                      {PURPOSES.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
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
                      Start (optional)
                      <input
                        type="time"
                        name="start"
                        defaultValue={
                          !moved && task?.startMinute !== undefined
                            ? clock(task.startMinute)
                            : ""
                        }
                      />
                    </label>
                    <label>
                      Slot minutes
                      <input
                        name="slot"
                        type="number"
                        min={1}
                        max={1440}
                        defaultValue={moved ? "" : task?.slotMinutes}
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
    const now = new Date();
    const activeStudyMinutes = active && isQualifyingStudyActivity(active.activityType)
      ? Math.floor((active.accumulated + (active.phase === "focus" && active.runWall !== null ? Math.max(0, now.getTime() - active.runWall) : 0)) / 60000)
      : 0;
    const activeSessionStartMinute = active && dayKey(new Date(active.started)) === date ? minuteOfDayColombo(new Date(active.started)) : undefined;
    const ranked = suggest
      ? recommendations(topics, lessons, prefs, itemsOf(items, "exam"), date)
      : [];
    const proposal = proposeReplan({
      date,
      now,
      items,
      ranked,
      excluded: skip,
      activeId: active?.planId ?? active?.task,
      activeSessionRunning: !!active,
      activeStudyMinutes,
      activeSessionStartMinute,
      activeSessionId: active?.id,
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
            <summary>Unscheduled ({plan.unscheduled.length})</summary>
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
  date,
  compact = false,
}: {
  linkedTask?: string;
  date: string;
  compact?: boolean;
}) {
  const { items, save, orderPlan, useTimer } = useWorkspace();
  const active = useTimer((s) => !!s.active);
  const today = useToday();
  const focus = useFocusLink();
  const navigate = useNavigate();
  const [draft, edit] = useState<Draft>(),
    [preview, setPreview] = useState(false),
    [error, setError] = useState("");
  const [focusContext, setFocusContext] = useState<ActivityLaunchContext>();
  const [focusTopic, setFocusTopic] = useState("");
  function launchActivity(context: ActivityLaunchContext, selectedTopic?: string) {
    const topicIds = context.topicIds ?? [];
    if (topicIds.length > 1 && !selectedTopic) {
      setFocusContext(context);
      setFocusTopic(topicIds[0]);
      return;
    }
    const topicIdsForLaunch = selectedTopic ? [selectedTopic] : topicIds;
    focus({ track: context.track, subject: context.subject, topic: topicIdsForLaunch.length === 1 ? topicIdsForLaunch[0] : undefined, topicIds: topicIdsForLaunch, activityType: context.activityType, task: context.taskId, block: context.blockId, planId: context.taskId, recordingId: context.recordingId, paperPracticeId: context.paperPracticeId, paperStage: context.paperStage, purpose: context.purpose });
  }
  function launchPlaylistActivity(context: ActivityLaunchContext) {
    void navigate("/timer", { state: { activityContext: context } });
  }
  const [attendanceBlock, setAttendanceBlock] = useState<(Item<"block"> & { subject: string })>();
  const rows = agendaForDay(items, date);
  const linkedRow =
    linkedTask &&
    rows.find(
      ({ item }) => (item.kind === "task" ? item.id : item.task) === linkedTask,
    )?.item.id;
  useEffect(() => {
    if (!linkedRow) return;
    const target = document.getElementById("linked-study");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  }, [linkedRow]);
  const tasks = itemsOf(items, "task");
  const sessions = itemsOf(items, "session");
  const fixed = itemsOf(items, "block");
  const backlog = tasks.filter(
    (t) =>
      !t.completed &&
      (!t.date || t.date < date) &&
      !fixed.some((b) => b.task === t.id),
  );
  const availability = dayAvailability(items, date);
  const planned = rows.reduce(
    (n, r) => n + (r.study && r.slot ? r.slot.end - r.slot.start : 0),
    0,
  );
  const actual = secondsForDay(sessions, date);
  const allocations = rows
    .filter((r) => r.study && r.slot)
    .map((r) => ({
      name: subjectGroup(focusPlan(r.item, items).subject),
      minutes: r.slot!.end - r.slot!.start,
    }));
  const untimed = rows.flatMap((r) =>
    r.item.kind === "task" && !r.slot ? [r.item] : [],
  );
  function reorder(index: number, step: number) {
    const ordered = [...untimed];
    ordered.splice(index + step, 0, ...ordered.splice(index, 1));
    orderPlan(ordered).catch((e) => setError(String(e)));
  }
  function row({ item, slot, study }: (typeof rows)[number]) {
    const task =
      item.kind === "task" ? item : tasks.find((t) => t.id === item.task);
    const subject = itemsOf(items, "subject").find(
      (s) => s.id === (item.subject ?? task?.subject),
    );
    const color = study ? palette[subjectGroup(subject?.id)] : "#91AB91";
    const conflict =
      slot &&
      (slot.end > 1440 ||
        rows.some((r) => r.item !== item && r.slot && overlaps(slot, r.slot)) ||
        (item.kind === "block" && item.task && task?.date !== date));
    const index = task ? untimed.indexOf(task) : -1;
    const attendance = item.kind === "block" && item.seriesId && item.subject &&
      ["school", "tuition"].includes(item.category ?? "") && item.date <= today;
    const attendanceOccurrence = attendance && item.kind === "block" && item.subject ? { ...item, subject: item.subject } : undefined;
    const linkedLesson = attendanceOccurrence ? itemsOf(items, "lesson").find((lesson) => lesson.blockId === attendanceOccurrence.id) : undefined;
    const remaining = task && remainingTaskMinutes(task, sessions);
    return (
      <article
        className="agendaLine"
        id={item.id === linkedRow ? "linked-study" : undefined}
        tabIndex={item.id === linkedRow ? -1 : undefined}
        aria-label={item.id === linkedRow ? task?.title : undefined}
        key={item.id}
        style={{ "--marker": color } as React.CSSProperties}
      >
        <span>
          {slot
            ? clock(slot.start) + " – " + clock(slot.end)
            : task?.minutes
              ? duration(task.minutes)
              : "Any time"}
        </span>
        <div className="highlight">
          {task && (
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
            <strong>
              {subject?.title ??
                (study
                  ? (task?.purpose ?? "Study")
                  : item.kind === "block"
                    ? item.category
                    : "")}
            </strong>
            <p className={task?.completed ? "line-through" : ""}>
              {item.title}
            </p>
            {conflict && <small>Check conflicting time or link</small>}
            {task?.locked && <small>Locked · </small>}
            {task?.purpose === "Revising" && subject && (
              <small>Revision · </small>
            )}
            {remaining === 0 && !task?.completed && (
              <small>Estimate reached · review task</small>
            )}
            {task?.carriedFrom && <small>From {task.carriedFrom}</small>}
            {item.kind === "block" && item.seriesId && <small>Recurring commitment</small>}
          </div>
          {study && !task?.completed && (
            <button
              aria-label={
                (active
                  ? "View timer · "
                  : item.subject || task?.subject
                    ? "Study "
                    : "Choose subject · ") + item.title
              }
              onClick={() => launchActivity(focusPlan(item, items))}
            >
              <Play size={16} />
            </button>
          )}
          {attendanceOccurrence && <button className="secondary" disabled={active || date > today} onClick={() => setAttendanceBlock(attendanceOccurrence)}>{linkedLesson ? "Review attendance" : "Record attendance"}</button>}
          {!compact && (
            <button
              aria-label={"Edit " + item.title}
              onClick={() => edit({ kind: item.kind, entry: item })}
            >
              <Pencil size={16} />
            </button>
          )}
          {!compact && index >= 0 && untimed.length > 1 && (
            <div>
              <button
                aria-label="Move up"
                disabled={!index}
                onClick={() => reorder(index, -1)}
              >
                <ArrowUp size={15} />
              </button>
              <button
                aria-label="Move down"
                disabled={index === untimed.length - 1}
                onClick={() => reorder(index, 1)}
              >
                <ArrowDown size={15} />
              </button>
            </div>
          )}
        </div>
      </article>
    );
  }
  return (
    <div id="plan" className={compact ? "" : "planColumns"}>
      <section className="sf-stack">
        <div className="sf-row">
          <h2>{compact ? "Today’s agenda" : pretty(date)}</h2>
          {compact ? (
            <Link to="/planner">Edit plan</Link>
          ) : (
            <b>{duration(planned)} planned</b>
          )}
        </div>
        {compact && (
          <small>
            {tasks.filter((t) => t.date === date && t.completed).length}{" "}
            completed ·{" "}
            {tasks.filter((t) => t.date === date && !t.completed).length}{" "}
            remaining
          </small>
        )}
        {rows.filter((r) => r.slot).map(row)}
        {!compact && !rows.some((r) => r.slot) && (
          <p>No timed plans yet. Add study or reserve time for a break.</p>
        )}
        {untimed.length > 0 && (
          <>
            <h3>Unscheduled</h3>
            {rows.filter((r) => !r.slot).map(row)}
          </>
        )}
        <div className="actions">
          <button className="secondary" onClick={() => edit({ kind: "task" })}>
            Add study
          </button>
          {!compact && (
            <button
              className="secondary"
              onClick={() => edit({ kind: "block" })}
            >
              Add commitment
            </button>
          )}
        </div>
        {!compact && backlog.length > 0 && (
          <details>
            <summary>Undated &amp; carry-over ({backlog.length})</summary>
            {backlog.map((t) => (
              <div className="sf-row ruled" key={t.id}>
                <span>
                  {t.date ?? "Undated"} · {t.title}
                </span>
                <button
                  className="secondary"
                  onClick={() => edit({ kind: "task", entry: t })}
                >
                  Edit / move
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    if (
                      confirm(
                        "Move to " + date + " and clear any old slot and lock?",
                      )
                    )
                      save(movePlan(t, date), t).catch((e) =>
                        setError(String(e)),
                      );
                  }}
                >
                  Move here
                </button>
              </div>
            ))}
          </details>
        )}
      {!compact && <StudyPlaylist
        date={date}
        tasks={tasks}
        launch={launchPlaylistActivity}
        save={async (task, baseline) => { await save(task, baseline); }}
        reorder={orderPlan}
        linkedTaskIds={fixed.flatMap((block) => block.task ? [block.task] : [])}
        edit={(task) => edit({ kind: "task", entry: task })}
      />}
      </section>
      {!compact && (
        <section className="budget sf-stack">
          <h2>{compact ? "Today’s focus budget" : "Daily focus budget"}</h2>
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
                    <i className="chip" style={{ background: palette[name] }} />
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
                  value={Math.min(actual, availability.focusBudgetMinutes * 60)}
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
              Replan needs your available hours. You can add study without them.
            </p>
          )}
          <div className="actions">
            <button
              className="secondary"
              onClick={() => edit({ kind: "plannerDay", entry: availability })}
            >
              {availability ? "Edit availability" : "Set availability"}
            </button>
            {date >= today && (
              <button
                className="secondary"
                onClick={() =>
                  availability ? setPreview(true) : edit({ kind: "plannerDay" })
                }
              >
                <RefreshCw size={15} />
                Replan {date === today ? "today" : "day"}
              </button>
            )}
          </div>
          {!compact && (
            <>
              <h2>Upcoming exams</h2>
              {upcomingExams(itemsOf(items, "exam"), today).map((e) => (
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
      )}
      {error && <p role="alert">{error}</p>}
      {draft && (
        <EntryForm draft={draft} date={date} close={() => edit(undefined)} />
      )}
      {preview && <Preview date={date} close={() => setPreview(false)} />}
      {attendanceBlock && <ScheduledAttendanceEditor key={attendanceBlock.id} block={attendanceBlock} lesson={itemsOf(items, "lesson").find((lesson) => lesson.blockId === attendanceBlock.id)} close={() => setAttendanceBlock(undefined)} />}
      {focusContext && <StudyDialog title="Choose a topic for Focus" close={() => setFocusContext(undefined)}>
        <div className="sf-stack">
          {(focusContext.topicIds ?? []).map((id) => <label key={id}><input type="radio" name="focus-topic" value={id} checked={focusTopic === id} onChange={() => setFocusTopic(id)} />{items.find((record) => record.kind === "topic" && record.id === id)?.title ?? id}</label>)}
          <p>This activity covers multiple topics. Choose the topic for this Focus session.</p>
          <button className="primary" onClick={() => { launchActivity(focusContext, focusTopic); setFocusContext(undefined); }}>Start Focus</button>
        </div>
      </StudyDialog>}
    </div>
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
export function Planner({ projectDay, projectWeek }: { projectDay?: ProjectDay; projectWeek?: ProjectWeek } = {}) {
  const today = useToday(),
    { items, save, useTimer } = useWorkspace();
  const activeTimer = useTimer((state) => state.active);
  const activeSession = !!activeTimer;
  const activeTaskId = activeTimer?.task;
  const [params, setParams] = useSearchParams();
  const view = params.get("view") ?? "week";
  const [selected, setDate] = useState<string>();
  const [backlogDraft, setBacklogDraft] = useState<Draft>();
  const requestedTask = params.get("task");
  const linkedDay = requestedTask
    ? itemsOf(items, "task").find((task) => task.id === requestedTask)?.date
    : undefined;
  const date = selected ?? linkedDay ?? today;
  const month = view === "month";
  const availabilityFor = (day: string): DailyAvailability => {
    const stored = dayAvailability(items, day);
    return { date: day, available: stored ? [{ startMinute: stored.startMinute, endMinute: stored.endMinute }] : [], fixedIntervals: [] };
  };
  const weekStartDate = weekStart(date);
  const weekAvailability = Array.from({ length: 7 }, (_, index) => availabilityFor(shiftDay(weekStartDate, index)));
  const projectionNow = new Date();
  const activeStudyMinutes = activeTimer && activeTimer.activityType !== "school" && activeTimer.activityType !== "live-class"
    ? Math.floor((activeTimer.accumulated + (activeTimer.phase === "focus" && activeTimer.runWall !== null ? Math.max(0, projectionNow.getTime() - activeTimer.runWall) : 0)) / 60000)
    : 0;
  const activeSessionStartMinute = activeTimer && dayKey(new Date(activeTimer.started)) === today ? minuteOfDayColombo(new Date(activeTimer.started)) : undefined;
  const dayProjection = projectDay?.({ date, records: items, availability: availabilityFor(date), now: projectionNow, activeTaskIds: activeTaskId ? [activeTaskId] : [], activeStudyMinutes, activeSessionRunning: !!activeTimer, activeSessionId: activeTimer?.id, activeSessionStartMinute });
  const weekProjection = projectWeek?.({ startDate: weekStartDate, records: items, availability: weekAvailability, now: projectionNow, activeTaskIds: activeTaskId ? [activeTaskId] : [], activeStudyMinutes, activeSessionRunning: !!activeTimer, activeSessionId: activeTimer?.id, activeSessionStartMinute });
  const days = month
    ? monthDays(date.slice(0, 7))
    : view === "day" ? [date] : Array.from({ length: 7 }, (_, i) => shiftDay(weekStart(date), i));
  const jump = (n: number) =>
    setDate(
      month
        ? shiftDay(n < 0 ? days[0] : days.at(-1)!, n)
        : shiftDay(date, (view === "day" ? 1 : 7) * n),
    );
  return (
    <>
      <Masthead
        title="Planner"
        note="Plan, adapt, and stay consistent."
        art="laptop"
      />
      <div className="sf-row">
        <div className="switcher">
          {["day", "week", "month", "goals", "backlog"].map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => setParams({ view: v })}
            >
              {v === "goals" ? "Long term" : v}
            </button>
          ))}
        </div>
        {view !== "goals" && view !== "backlog" && (
          <div className="actions">
            <button
              className="secondary"
              aria-label="Previous"
              onClick={() => jump(-1)}
            >
              <ChevronLeft size={17} />
            </button>
            <b>{pretty(date, { month: "long", year: "numeric" })}</b>
            <button
              className="secondary"
              aria-label="Next"
              onClick={() => jump(1)}
            >
              <ChevronRight size={17} />
            </button>
            <button className="secondary" onClick={() => setDate(today)}>
              Today
            </button>
          </div>
        )}
      </div>
      {view === "backlog" ? (
        <BacklogView
          today={today}
          onPlan={(suggestion, topicIds, planDate) => {
            setDate(planDate);
            const uniqueTopicIds = [...new Set(topicIds)];
            setBacklogDraft({ kind: "task", backlog: { ...suggestion, topicIds: uniqueTopicIds, backlogSource: suggestion.backlogSource && uniqueTopicIds.length ? { ...suggestion.backlogSource, topicId: uniqueTopicIds[0] } : suggestion.backlogSource }, selectedDate: planDate });
          }}
          onOpenTask={(task) => setBacklogDraft({ kind: "task", entry: task, selectedDate: task.date ?? date })}
        />
      ) : view !== "goals" && (
        <>
          {view === "week" && <PlannerWeek
            startDate={weekStartDate}
            projection={weekProjection}
            tasks={itemsOf(items, "task")}
            sessions={itemsOf(items, "session")}
            linkedTaskIds={itemsOf(items, "block").flatMap((block) => block.task ? [block.task] : [])}
            onSelectDay={(selectedDate) => { setDate(selectedDate); setParams({ view: "day" }); }}
            onSaveTask={async (task, baseline) => { await save(task, baseline); }}
          />}
          <div className={month ? "dates month" : "dates"}>
            {days.map((d, i) => {
              const mins = agendaForDay(items, d).reduce(
                (n, r) =>
                  n + (r.study && r.slot ? r.slot.end - r.slot.start : 0),
                0,
              );
              return (
                <button
                  style={
                    month && !i
                      ? {
                          gridColumnStart:
                            1 + ((new Date(d).getUTCDay() + 6) % 7),
                        }
                      : undefined
                  }
                  key={d}
                  onClick={() => setDate(d)}
                  aria-pressed={date === d}
                  aria-label={pretty(d)}
                >
                  <span>{pretty(d, { weekday: "short" })}</span>
                  <strong>{+d.slice(-2)}</strong>
                  <small>{mins ? duration(mins) : "–"}</small>
                </button>
              );
            })}
          </div>
          {requestedTask && !linkedDay && !selected && (
            <p role="status">
              The linked study has no date or is unavailable. Showing today’s
              agenda.
            </p>
          )}
          {view === "day" ? <PlannerDay date={date} projection={dayProjection} sessions={itemsOf(items, "session")} tasks={itemsOf(items, "task")} active={activeSession}>
            <Agenda key={date} date={date} linkedTask={selected ? undefined : (requestedTask ?? undefined)} />
          </PlannerDay> : <Agenda key={date} date={date} linkedTask={selected ? undefined : (requestedTask ?? undefined)} />}
        </>
      )}
      {view !== "backlog" && view !== "goals" && <RecurringCommitments today={today} />}
      {view !== "backlog" && <Milestones date={date} days={view === "goals" ? undefined : days} />}
      {backlogDraft && <EntryForm key={backlogDraft.entry?.id ?? backlogDraft.backlog?.id ?? "new-backlog-task"} draft={backlogDraft} date={backlogDraft.selectedDate ?? date} close={() => setBacklogDraft(undefined)} />}
    </>
  );
}
