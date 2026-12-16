import { useMemo, useState } from "react";
import type { Item } from "./domain";
import type { DayProjection, WeekProjection } from "./rhythm-contracts";
import type { TimedFlexibleProjection } from "./planner-ribbon";
import { dayKey } from "./calculations";

const minutes = (value: number) => `${Math.floor(value / 60)}h ${value % 60}m`;
const dateOf = (session: Item<"session">) => dayKey(new Date(session.started));

export function PlannerWeek({ startDate, projection, tasks, sessions, linkedTaskIds, onSelectDay, onSaveTask }: {
  startDate: string;
  projection?: WeekProjection;
  tasks: Item<"task">[];
  sessions: Item<"session">[];
  linkedTaskIds: string[];
  onSelectDay: (date: string) => void;
  onSaveTask: (task: Item<"task">, baseline: Item<"task">) => Promise<void>;
}) {
  const [moving, setMoving] = useState("");
  const [error, setError] = useState("");
  const projections = useMemo(() => new Map((projection?.days ?? []).map((day) => [day.date, day])), [projection]);
  const dates = projection?.days.map((day) => day.date) ?? Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${startDate}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + index); return date.toISOString().slice(0, 10);
  });
  const move = (task: Item<"task">, date: string) => {
    if (!dates.includes(date) || date === task.date || task.locked || linkedTaskIds.includes(task.id)) return;
    const moved = { ...task, date, carriedFrom: task.date ?? task.carriedFrom };
    delete moved.startMinute;
    delete moved.slotMinutes;
    delete moved.locked;
    void onSaveTask(moved, task).then(() => { setMoving(""); setError(""); }).catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)));
  };
  return <section className="sf-stack" aria-label="Week workload">
    <h2>Week workload</h2>
    {!projection && <p role="status">Workload projections are unavailable until the scheduling provider is connected.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="sf-stack">
      {dates.map((date) => {
        const day: DayProjection | undefined = projections.get(date);
        const dayTasks = tasks.filter((task) => task.date === date && !task.completed);
        const completed = sessions.filter((session) => dateOf(session) === date).reduce((sum, session) => sum + session.seconds, 0) / 60;
        const available = day?.availability.available.reduce((sum, interval) => sum + interval.endMinute - interval.startMinute, 0);
        const planned = day ? day.scheduledActivities.reduce((sum, activity) => sum + activity.endMinute - activity.startMinute, 0) + day.flexibleProjections.reduce((sum, activity) => sum + activity.projectedMinutes, 0) : undefined;
        const flexible = (day?.flexibleProjections ?? []) as Array<TimedFlexibleProjection | { task: Item<"task">; projectedMinutes: number }>;
        const conflicts = day?.warnings ?? [];
        const overloaded = planned !== undefined && available !== undefined && planned > available;
        const target = tasks.find((task) => task.id === moving && task.date === date);
        return <article className="sf-stack ruled" key={date}>
          <div className="sf-row"><button className="secondary" onClick={() => onSelectDay(date)}>{date}</button><span>{planned === undefined ? "Projection unavailable" : `${minutes(planned)} planned`}</span></div>
          <div className="sf-row"><span>Available study time</span><strong>{available === undefined ? "—" : minutes(available)}</strong></div>
          <div className="sf-row"><span>Completed study time</span><strong>{minutes(completed)}</strong></div>
          <div className="sf-row"><span>Outstanding activities</span><strong>{day ? day.unallocatedActivities.length : dayTasks.length}</strong></div>
          {day?.fixedIntervals.map((interval) => <small key={interval.id}>{interval.title} · fixed</small>)}
          {day?.scheduledActivities.map((activity) => <small key={activity.task.id}>{activity.task.title} · planned{activity.fixed ? " · locked" : ""}</small>)}
          {flexible.map((activity, index) => <small key={`flex-${activity.task.id}-${"startMinute" in activity ? activity.startMinute : index}-${"endMinute" in activity ? activity.endMinute : activity.projectedMinutes}`}>{activity.task.title} · projected ({activity.projectedMinutes} min)</small>)}
          {day?.unallocatedActivities.map(({ task, reason }) => <small key={`open-${task.id}`}>{task.title} · {reason}</small>)}
          {(overloaded || conflicts.length > 0) && <p role="alert">{overloaded ? "Overloaded: planned study exceeds available study time. " : ""}{conflicts.map((warning) => warning.message).join(" ")}</p>}
          {dayTasks.some((task) => !task.locked && !linkedTaskIds.includes(task.id)) && <div className="sf-row"><label>Move activity<select aria-label={`Move study from ${date}`} value={target?.id ?? ""} onChange={(event) => setMoving(event.target.value)}><option value="">Choose activity</option>{dayTasks.filter((task) => !task.locked && !linkedTaskIds.includes(task.id)).map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>{target && <label>To day<input type="date" min={dates[0]} max={dates.at(-1)} onChange={(event) => move(target, event.target.value)} /></label>}</div>}
        </article>;
      })}
    </div>
  </section>;
}
