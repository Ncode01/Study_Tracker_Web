import type { Item } from "./domain";
import type { DayProjection, FixedInterval, ScheduledActivity } from "./rhythm-contracts";
import { dayKey } from "./calculations";

/** Agent C may extend its flexible projection with the placed interval. */
export type TimedFlexibleProjection = {
  task: Item<"task">;
  projectedMinutes: number;
  startMinute: number;
  endMinute: number;
};

const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const colomboMinute = (stamp: string) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(stamp));
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
};

export function PlannerRibbon({ projection, sessions = [], tasks = [] }: { projection?: DayProjection; sessions?: Item<"session">[]; tasks?: Item<"task">[] }) {
  if (!projection) return <p role="status">Day ribbon appears when a scheduling projection is available.</p>;
  const flexible = projection.flexibleProjections as Array<TimedFlexibleProjection | { task: Item<"task">; projectedMinutes: number }>;
  const rows = [
    ...sessions.filter((session) => dayKey(new Date(session.started)) === projection.date).map((session) => {
      const start = colomboMinute(session.started);
      const end = dayKey(new Date(session.ended)) === projection.date ? colomboMinute(session.ended) : 1440;
      return { start, end: Math.max(start, end), title: tasks.find((task) => task.id === (session.planId ?? session.task))?.title ?? session.topic ?? "Study session", kind: "actual", state: "actual" };
    }),
    ...projection.fixedIntervals.map((entry: FixedInterval) => ({ start: entry.startMinute, end: entry.endMinute, title: entry.title, kind: entry.kind, state: "fixed" })),
    ...projection.scheduledActivities.map((entry: ScheduledActivity) => ({ start: entry.startMinute, end: entry.endMinute, title: entry.task.title, kind: "study", state: entry.fixed ? "planned · locked" : "planned" })),
    ...flexible.flatMap((entry) => "startMinute" in entry && "endMinute" in entry ? [{ start: entry.startMinute, end: entry.endMinute, title: entry.task.title, kind: "study", state: "projected" }] : []),
    ...projection.freeIntervals.map((interval) => ({ start: interval.startMinute, end: interval.endMinute, title: "Free time", kind: "free", state: "available" })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  return <section aria-label="Day ribbon" className="sf-stack">
    <h3>Day ribbon</h3>
    {!rows.length && <p>No timed activities in this projection.</p>}
    {rows.map((row, index) => <div className="sf-row ruled" key={`${row.kind}-${row.title}-${index}`}>
      <time>{clock(row.start)}–{clock(row.end)}</time><span>{row.title}</span><small>{row.state}</small>
    </div>)}
    {flexible.some((entry) => !("startMinute" in entry)) && <p>Flexible activities without a timed projection remain unscheduled.</p>}
  </section>;
}
