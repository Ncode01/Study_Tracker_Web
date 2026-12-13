import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import { type Item, itemsOf } from "./domain";
import { gapLabels, learningOf, type recommendations } from "./al";
import { useWorkspace } from "./workspace";
import { useFocusLink } from "./study-ui";
import { agendaForDay, minuteOfDayColombo, dayAvailability } from "./planning";
import { focusPlan } from "./planner";
import { dayStudy, subjectGroup } from "./notebook-data";
import { Legend, Squares, timeText } from "./notebook";
import { Masthead } from "./notebook-ui";
import { weekStart, shiftDay, secondsForDay } from "./calculations";
import { palette, profileFor } from "./pilot";
export function TodayLead({
  date,
  ranked,
  latest,
}: {
  date: string;
  ranked: ReturnType<typeof recommendations>;
  latest?: Item<"topic">;
}) {
  const { items, prefs, useTimer, username, allRecords } = useWorkspace();
  const profile = profileFor(username)!;
  const active = useTimer((s) => s.active);
  const focus = useFocusLink();
  const now = new Date(),
    minute = minuteOfDayColombo(now);
  const sessions = itemsOf(allRecords, "session").filter(
    (s) => s.track === profile.pathway,
  );
  const row = dayStudy(sessions, date);
  const week = Array.from({ length: 7 }, (_, i) =>
    secondsForDay(sessions, shiftDay(weekStart(date), i)),
  ).reduce((a, b) => a + b, 0);
  const plan = agendaForDay(items, date).filter(
    (r) =>
      r.study &&
      !itemsOf(items, "task").find(
        (t) => t.id === focusPlan(r.item, items).planId,
      )?.completed,
  );
  const task =
    plan.find((r) => r.slot && r.slot.start <= minute && r.slot.end > minute) ??
    plan.find((r) => !r.slot) ??
    plan.find((r) => r.slot!.start > minute) ??
    plan[0];
  const rec = ranked.find((r) => r.tier < 2) ?? (!task ? ranked[0] : undefined);
  const topic = rec?.topic ?? latest;
  const planned = !rec && task;
  const action = planned
    ? focusPlan(planned.item, items)
    : topic
      ? {
          subject: topic.subject,
          topic: topic.id,
          purpose:
            rec?.purpose ??
            (learningOf(topic) === "Practicing"
              ? ("Practicing" as const)
              : ("Learning" as const)),
        }
      : undefined;
  const target = prefs.dailyTargetMinutes;
  const capacity = dayAvailability(items, date)?.focusBudgetMinutes || target;
  const count = Math.max(
    1,
    Math.ceil(Math.max(row.total / 60, capacity || 600) / 30),
  );
  const subject = itemsOf(items, "subject").find(
    (s) => s.id === (active ?? action)?.subject,
  );
  const title = active
    ? "Pick up your session"
    : planned
      ? planned.item.title
      : topic
        ? topic.title
        : "Choose your first step";
  const estimate = planned
    ? planned.slot
      ? planned.slot.end - planned.slot.start
      : planned.item.minutes
    : rec?.purpose === "Revising"
      ? (topic?.reviewMinutes ?? prefs.reviewEstimateMinutes)
      : topic?.minutes;
  return (
    <>
      <Masthead
        title={
          "Good " +
          (minute < 720 ? "morning" : minute < 1080 ? "afternoon" : "evening") +
          ", " +
          profile.short +
          "."
        }
        note="Another little page in your story."
        art="cake"
        kicker={now.toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: profile.zone,
        })}
      />
      <div className="todayStats">
        <div className="metrics">
          <div>
            Studied today<b>{timeText(row.total)}</b>
          </div>
          <div>
            Daily target
            {target ? (
              <b>{timeText(target * 60)}</b>
            ) : (
              <Link to="/settings">Set target</Link>
            )}
          </div>
          <div>
            This week<b>{timeText(week)}</b>
            {target > 0 && (
              <progress
                max={target * 420}
                value={Math.min(week, target * 420)}
              />
            )}
          </div>
        </div>
        <Squares row={row} unit={30} count={count} />
        <Legend unit={30} />
        <small className="scaleNote">
          {count * 30} min scale · {plan.length} unfinished study{" "}
          {plan.length === 1 ? "entry" : "entries"}
        </small>
      </div>
      <section
        className="nextSheet"
        style={
          {
            "--marker": palette[subjectGroup(subject?.id)],
          } as React.CSSProperties
        }
      >
        <small className="eyebrow">Next step</small>
        <h2>{title}</h2>
        {active || action ? (
          <>
            <p>
              {subject?.title ?? "Choose a subject in Focus"} ·{" "}
              {(active ?? action)?.purpose}
              {!active && estimate ? " · " + estimate + " min" : ""}
            </p>
            <div className="sf-row">
              <span>
                {active
                  ? "Your timer is ready."
                  : rec
                    ? gapLabels[rec.reason] +
                      (rec.reason.startsWith("exam") && rec.exam
                        ? " · " +
                          (rec.exam.scopeStatus === "confirmed"
                            ? "Confirmed"
                            : "Tentative") +
                          " · " +
                          rec.exam.title
                        : "")
                    : planned
                      ? "From your plan"
                      : "Continue where you left off"}
              </span>
              <button className="primary" onClick={() => focus(action)}>
                <Play size={16} />
                {active ? "Resume" : "Start now"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Add the topics you’re working on or plan a study session.</p>
            <div className="actions">
              <Link className="primary" to="/syllabus">
                Set up syllabus
              </Link>
              <Link to="/planner">Open planner</Link>
            </div>
          </>
        )}
      </section>
    </>
  );
}
