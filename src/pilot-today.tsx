import { Link, useNavigate } from "react-router-dom";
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
import type { NextAction } from "./next-actions";
export function TodayLead({
  date,
  ranked,
  latest,
  dismiss,
  nextActions,
}: {
  date: string;
  ranked: ReturnType<typeof recommendations>;
  dismiss: (id: string) => void;
  latest?: Item<"topic">;
  nextActions?: NextAction[];
}) {
  const { items, prefs, useTimer, username, allRecords } = useWorkspace();
  const profile = profileFor(username)!;
  const { active, finish, recovered } = useTimer();
  const focus = useFocusLink();
  const navigate = useNavigate();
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
        (t) => t.id === focusPlan(r.item, items).taskId,
      )?.completed,
  );
  const task =
    plan.find((r) => r.slot && r.slot.start <= minute && r.slot.end > minute) ??
    plan.find((r) => !r.slot) ??
    plan.find((r) => r.slot!.start > minute) ??
    plan[0];
  const rec = ranked.find((r) => r.tier < 2) ?? (!task ? ranked[0] : undefined);
  const nextAction = nextActions?.[0];
  const topic = rec?.topic ?? latest;
  const match =
    rec && plan.find((r) => focusPlan(r.item, items).topicIds?.includes(rec.topic.id));
  const planned = rec ? match : task;
  const action = planned
    ? {
        ...focusPlan(planned.item, items),
        ...(rec ? { purpose: rec.purpose } : {}),
      }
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
  const available = dayAvailability(items, date)?.focusBudgetMinutes;
  const capacity = available ?? target;
  const count = Math.max(1, Math.ceil(Math.max(row.total / 60, capacity) / 30));
  const subjectId = active?.subject ?? nextAction?.subjectId ?? action?.subject;
  const subject = itemsOf(items, "subject").find((s) => s.id === subjectId);
  const title = active
    ? finish
      ? "Finish saving your session"
      : recovered
        ? "Recover your timer"
        : active.runMono === null
          ? "Session paused"
          : "Focus in progress"
          : nextAction
            ? nextAction.title
            : planned
      ? planned.item.title
      : topic
        ? topic.title
        : "Choose your first step";
  const estimate = nextAction?.estimatedMinutes ?? (planned
    ? planned.slot
      ? planned.slot.end - planned.slot.start
      : planned.item.minutes
    : rec?.purpose === "Revising"
      ? (topic?.reviewMinutes ?? prefs.reviewEstimateMinutes)
      : topic?.minutes);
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
        {active || action || nextAction ? (
          <>
            <p>
              {subject?.title ?? (nextAction?.destination === "timer" ? "Current session" : nextAction?.destination === "planner" ? "Academic work" : "Choose a subject in Focus")} ·{" "}
              {active?.purpose ?? (nextAction ? nextAction.explanation : action?.purpose)}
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
                  : nextAction
                    ? nextAction.explanation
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
              <button className="primary" onClick={() => nextAction?.destination === "planner"
                ? void navigate("/planner?view=backlog")
                : nextAction?.destination === "exam-scope"
                  ? void navigate(`/syllabus/${nextAction.subjectId}?exam=${encodeURIComponent(nextAction.sourceRecordIds[0] ?? "")}`)
                  : nextAction?.destination === "timer"
                    ? void navigate("/timer")
                  : focus(nextAction?.launchContext ? {
                    track: nextAction.launchContext.track, subject: nextAction.launchContext.subject,
                    topic: nextAction.launchContext.topicIds?.length === 1 ? nextAction.launchContext.topicIds[0] : undefined,
                    topicIds: nextAction.launchContext.topicIds, activityType: nextAction.launchContext.activityType,
                    purpose: nextAction.launchContext.purpose, task: nextAction.launchContext.taskId,
                    block: nextAction.launchContext.blockId, recordingId: nextAction.launchContext.recordingId,
                    paperPracticeId: nextAction.launchContext.paperPracticeId, paperStage: nextAction.launchContext.paperStage,
                  } : nextAction ? { track: "al-2028" } : action)}>
                <Play size={16} />
                {active
                  ? "View timer"
                  : nextAction?.type === "complete-session" ? "Finish saving"
                    : nextAction?.type === "resume-session" ? "Resume focus"
                    : nextAction?.destination === "planner" ? nextAction.type === "recording-details" ? "Add recording details" : nextAction.type === "lesson-catchup" ? "Confirm catch-up" : "Plan activity"
                    : nextAction?.destination === "exam-scope" ? "Open exam scope"
                    : nextAction?.recordingId ? "Continue recording"
                  : !nextAction?.subjectId && !action?.subject
                    ? "Choose subject"
                    : "Start now"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Add the topics you’re working on or plan a study session.</p>
            <div className="actions">
              <Link className="primary" to="/timer">
                Choose a subject
              </Link>
              <Link to="/planner">Open planner</Link>
            </div>
          </>
        )}
        {!active && rec && (
          <button className="bare" onClick={() => dismiss(rec.topic.id)}>
            Dismiss suggestion
          </button>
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
