import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import { revisionCycleOf, type Item, itemsOf } from "./domain";
import { gapLabels, learningOf, type recommendations } from "./al";
import { useWorkspace } from "./workspace";
import { useFocusLink } from "./study-ui";
import {
  agendaForDay,
  minuteOfDayColombo,
  dayAvailability,
  taskCompleted,
} from "./planning";
import { focusPlan } from "./planner";
import { dayStudy, subjectGroup } from "./notebook-data";
import { Legend, Squares, timeText } from "./notebook";
import { Masthead } from "./notebook-ui";
import { weekStart, shiftDay, independentSecondsForDay } from "./calculations";
import { classifyStudyTime, occurrenceStudyCredits } from "./study-time";
import { palette, profileFor } from "./pilot";
import { planMatchesRecommendation } from "./today-plan-match";
export function TodayLead({
  date,
  ranked,
  latest,
  dismiss,
  capacity: currentCapacity,
}: {
  date: string;
  ranked: ReturnType<typeof recommendations>;
  dismiss: (id: string) => void;
  latest?: Item<"topic">;
  capacity?: number;
}) {
  const { items, prefs, useTimer, username, allRecords } = useWorkspace();
  const profile = profileFor(username)!;
  const { active, finish, recovered } = useTimer();
  const focus = useFocusLink();
  const now = new Date(),
    minute = minuteOfDayColombo(now);
  const { records, row, week, tasks } = useMemo(() => {
    const filtered = allRecords.filter((item) => item.track === profile.pathway);
    const sessions = itemsOf(filtered, "session").filter(
      (s) => classifyStudyTime(s) === "independent-study",
    );
    const credits = occurrenceStudyCredits(filtered).filter(
      (credit) => credit.classification === "independent-study",
    );
    const todayRow = dayStudy(sessions, date, {}, credits);
    const weekTotal = Array.from({ length: 7 }, (_, i) =>
      independentSecondsForDay(filtered, shiftDay(weekStart(date), i)),
    ).reduce((a, b) => a + b, 0);
    const taskMap = new Map(itemsOf(items, "task").map((t) => [t.id, t]));
    return { records: filtered, row: todayRow, week: weekTotal, tasks: taskMap };
  }, [allRecords, items, profile.pathway, date]);
  void records;
  const plan = agendaForDay(items, date).flatMap((entry) => {
    const { item } = entry;
    if (!entry.study || item.kind === "scheduled") return [];
    const linked = focusPlan(item, items).planId;
    const task = linked ? tasks.get(linked) : undefined;
    return task && taskCompleted(task, items) ? [] : [{ ...entry, item }];
  });
  const startable =
    currentCapacity === 0
      ? []
      : plan.filter(({ slot, item }) =>
          slot
            ? slot.start <= minute && slot.end > minute
            : currentCapacity === undefined ||
              Math.min(item.minutes ?? 25, 25) <= currentCapacity,
        );
  const task = startable.find((r) => r.slot) ?? startable[0];
  const rec = ranked.find((r) => r.tier < 2) ?? (!task ? ranked[0] : undefined);
  const topic =
    rec?.topic ?? ((currentCapacity ?? Infinity) >= 25 ? latest : undefined);
  const match =
    rec &&
    startable.find((r) =>
      planMatchesRecommendation(r.item, items, rec.topic, rec.purpose),
    );
  const planned = rec ? match : task;
  const action = planned
    ? focusPlan(planned.item, items)
    : topic
      ? {
          subject: topic.subject,
          topic: topic.id,
          reviewCycle:
            rec?.purpose === "Revising" ? revisionCycleOf(topic) : undefined,
          purpose:
            rec?.purpose ??
            (learningOf(topic) === "Practicing"
              ? ("Practicing" as const)
              : ("Learning" as const)),
        }
      : undefined;
  const target = prefs.dailyTargetMinutes;
  const available = dayAvailability(items, date)?.focusBudgetMinutes;
  const capacity = available ?? target;
  const count = Math.max(1, Math.ceil(Math.max(row.total / 60, capacity) / 30));
  const subject = itemsOf(items, "subject").find(
    (s) => s.id === (active ?? action)?.subject,
  );
  const title = active
    ? finish
      ? "Finish saving your session"
      : recovered
        ? "Recover your timer"
        : active.runMono === null
          ? "Session paused"
          : "Focus in progress"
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
      <Link className="todayJourneyLink" to="/syllabus/journey">Open Academic Journey</Link>
      <section
        className="nextSheet"
        style={
          {
            "--marker": palette[subjectGroup(subject?.id)],
          } as React.CSSProperties
        }
      >
        <small className="eyebrow">
          {available === 0 && !active
            ? "Rest day · optional study"
            : "Next step"}
        </small>
        <h2>{title}</h2>
        {match && !active && (
          <small>Also in your plan · {rec.topic.title}</small>
        )}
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
                  ? finish
                    ? "Time frozen on this device"
                    : recovered
                      ? "Check elapsed time before continuing."
                      : "Your session is on this device."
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
              <button
                type="button"
                className="primary"
                onClick={() => focus(action)}
              >
                <Play size={16} />
                {active
                  ? "View timer"
                  : !action?.subject
                    ? "Choose subject"
                    : "Start now"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Add the topics you’re working on or plan a study session.</p>
            <div className="actions">
              <Link
                className="primary"
                to="/timer"
                state={{ openSubjectPicker: true }}
              >
                Choose a subject
              </Link>
              <Link className="secondary" to="/planner">
                Open planner
              </Link>
            </div>
          </>
        )}
        {!active && rec && (
          <div className="actions nextSheet-actions">
            <button
              type="button"
              className="secondary nextSheet-dismiss"
              onClick={() => dismiss(rec.topic.id)}
            >
              Dismiss suggestion
            </button>
          </div>
        )}
      </section>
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
          </div>
        </div>
        <Squares row={row} unit={30} count={count} />
        <Legend unit={30} />
        <small className="scaleNote">
          {available === 0
            ? "Rest day · 0 min available"
            : available === undefined
              ? "No availability set"
              : available +
                " min available · " +
                Math.max(0, available - Math.ceil(row.total / 60)) +
                " min left"}{" "}
          · {plan.length} unfinished study{" "}
          {plan.length === 1 ? "entry" : "entries"}
        </small>
      </div>
    </>
  );
}
