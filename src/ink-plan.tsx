import { Link } from "react-router-dom";
import { makeBase, type Item } from "./domain";
import { useWorkspace } from "./workspace";
import type { Topic } from "./syllabus-view";
import { useState, useSyncExternalStore, useLayoutEffect, useRef } from "react";
import { shiftDay } from "./calculations";
import { InkSelect, options } from "./ink";
import { useToday } from "./study-ui";

function PlanFields({
  count,
  initial,
  minutes = 30,
}: {
  count?: number;
  initial: string;
  minutes?: number;
}) {
  const today = useToday(),
    tomorrow = shiftDay(today, 1);
  const [date, setDate] = useState(today),
    [duration, setDuration] = useState(String(minutes)),
    [purpose, setPurpose] = useState(initial);
  const total = Number(duration) * (count ?? 1);
  return (
    <div className="inkPlan">
      <div className="presets">
        {[
          [today, "Today"],
          [tomorrow, "Tomorrow"],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={date === value}
            onClick={() => setDate(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <label>
        Date
        <input
          type="date"
          required
          name="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <div className="presets">
        {[15, 30, 60, 90].map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={duration === String(m)}
            onClick={() => setDuration(String(m))}
          >
            {m}m
          </button>
        ))}
      </div>
      <label>
        {count ? "Minutes per topic" : "Minutes"}
        <input
          type="number"
          required
          name="minutes"
          value={duration}
          min={1}
          max={1440}
          onChange={(e) => setDuration(e.target.value)}
        />
      </label>
      <label>
        Purpose
        <InkSelect
          label={count ? "Purpose" : "Plan purpose"}
          name="purpose"
          value={purpose}
          items={options(["Learning", "Practicing", "Revising"])}
          onValue={setPurpose}
        />
      </label>
      {count && (
        <p role="status">
          <strong>
            {count} {count === 1 ? "task" : "separate tasks"} ·{" "}
            {Math.floor(total / 60)}h {total % 60}m total
          </strong>
          <br />
          {count} {count === 1 ? "topic" : "topics"} × {duration || 0} minutes ·{" "}
          {date}
        </p>
      )}
    </div>
  );
}

type Task = Item<"task">;
type Submission = { tasks: Task[]; busy: boolean; error?: string };

// Keep the exact payload across light dismissal, route changes and lost acknowledgements.
// The queue instance belongs to one authenticated workspace.
class PlanRequest {
  private state?: Submission;
  private listeners = new Set<() => void>();
  read = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  update(state?: Submission) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
const requests = new WeakMap<object, Map<string, PlanRequest>>();
export function usePlanRequest(rows: Topic[]) {
  const { marks, items } = useWorkspace();
  const key = JSON.stringify(rows.map((t) => t.id).sort());
  const account = requests.get(marks) ?? new Map<string, PlanRequest>();
  requests.set(marks, account);
  const request = account.get(key) ?? new PlanRequest();
  account.set(key, request);
  const state = useSyncExternalStore(request.subscribe, request.read);
  const savedIds =
    state && new Set(items.filter((i) => i.kind === "task").map((i) => i.id));
  const saved =
    !!state && !state.busy && state.tasks.every((t) => savedIds?.has(t.id));
  return { request, state, saved };
}

export function StudyPlanForm({
  rows,
  initial,
  bulk = false,
  completed,
}: {
  rows: Topic[];
  initial: string;
  bulk?: boolean;
  completed: (task: Task) => void;
}) {
  const { saveMarks, sync, topics } = useWorkspace();
  const { request, state, saved } = usePlanRequest(rows);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const offline = sync === "Offline" || sync === "Cached" || sync === "Error";
  async function send(tasks: Task[]) {
    if (request.read()?.busy || offline) return;
    const retry = !!request.read()?.error;
    request.update({ tasks, busy: true });
    try {
      const baselines = rows.map((t) => {
        const current = topics.byId.get(t.id);
        if (
          !current ||
          current.subject !== t.subject ||
          current.title !== t.title ||
          !topics.leafIds.has(t.id)
        )
          throw Error(
            "The curriculum changed. Check the selected topics before planning again.",
          );
        return retry ? current : t;
      });
      await saveMarks(tasks, baselines);
      request.update({ tasks, busy: false });
      if (mounted.current) completed(tasks[0]);
    } catch (e) {
      request.update({
        tasks,
        busy: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (rows.length > 100)
    return (
      <p role="alert">
        Select up to 100 topics per plan. You selected {rows.length}.
      </p>
    );
  const task = state?.tasks[0];
  if (state && task)
    return (
      <div className="sf-stack">
        <strong>
          {state.tasks.length} {state.tasks.length === 1 ? "study" : "studies"}{" "}
          · {task.date}
        </strong>
        <p>
          {task.purpose} · {task.minutes} min each ·{" "}
          {(task.minutes ?? 0) * state.tasks.length} min total
        </p>
        {state.busy ? (
          <p role="status">Saving your plan… Keep this tab open.</p>
        ) : (
          <>
            {saved ? (
              <p role="status">Added to your plan.</p>
            ) : (
              <p role="alert">
                {state.error ?? "Check Planner before adding this study again."}
              </p>
            )}
            <Link to={"/planner?task=" + task.id}>View Planner</Link>
            {!saved && state.error && (
              <button
                type="button"
                className="primary"
                disabled={offline}
                onClick={() => void send(state.tasks)}
              >
                Retry
              </button>
            )}
            <button
              type="button"
              className="secondary"
              onClick={() => {
                if (
                  saved ||
                  confirm(
                    "Stop retrying this plan? Check Planner for any studies already saved.",
                  )
                )
                  request.update();
              }}
            >
              {saved ? "Plan another" : "Discard request"}
            </button>
          </>
        )}
      </div>
    );
  return (
    <form
      className="sf-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (request.read()) return;
        const data = new FormData(e.currentTarget);
        void send(
          rows.map((t) => ({
            ...makeBase(),
            kind: "task",
            track: "al-2028",
            subject: t.subject,
            topic: t.id,
            title: t.title,
            priority: "Normal",
            date: String(data.get("date")),
            minutes: Number(data.get("minutes")),
            purpose: data.get("purpose") as Task["purpose"],
          })),
        );
      }}
    >
      {!bulk && <strong>{rows[0].title}</strong>}
      <PlanFields
        initial={initial}
        minutes={bulk ? 30 : (rows[0].reviewMinutes ?? 30)}
        count={bulk ? rows.length : undefined}
      />
      {offline && <p role="status">Reconnect to add studies to your plan.</p>}
      <button className="primary" disabled={offline}>
        {bulk ? "Add to plan" : "Add study"}
      </button>
    </form>
  );
}
