import type { ReactNode } from "react";
import type { DayProjection } from "./rhythm-contracts";
import { PlannerRibbon } from "./planner-ribbon";
import type { Item } from "./domain";
import { dayKey } from "./calculations";

const duration = (seconds: number) => `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;

export function PlannerDay({ date, projection, sessions = [], tasks = [], active = false, children }: { date: string; projection?: DayProjection; sessions?: Item<"session">[]; tasks?: Item<"task">[]; active?: boolean; children: ReactNode }) {
  const completed = sessions.filter((session) => dayKey(new Date(session.started)) === date);
  return <section className="sf-stack" aria-label={`Day plan ${date}`}>
    {active && <p role="status">A Focus session is active.</p>}
    {projection && <div className="sf-row"><span>Remaining study workload</span><strong>{projection.remainingWorkload.totalMinutes} min</strong></div>}
    {completed.length > 0 && <section className="sf-stack" aria-label="Completed study sessions">
      <h3>Completed sessions</h3>
      {completed.map((session) => <div className="sf-row ruled" key={session.id}><span>{tasks.find((task) => task.id === (session.planId ?? session.task))?.title ?? session.topic ?? "Study session"}</span><small>{duration(session.seconds)} actual</small></div>)}
    </section>}
    <PlannerRibbon projection={projection} sessions={sessions} tasks={tasks} />
    {children}
  </section>;
}
