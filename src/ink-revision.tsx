import { useState } from "react";
import { Frown, Meh, Smile, Play, CalendarPlus } from "lucide-react";
import { itemsOf, makeBase, MAX_REVIEW_INTERVAL_DAYS, REVIEW_OUTCOMES } from "./domain";
import { shiftDay } from "./calculations";
import type { Topic } from "./syllabus-view";
import { StudyDialog, useFocusLink, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";

export function eligible(topic: Topic, today: string) {
  const s = topic.schedule;
  return !!s && today > (s.lastReviewed ?? s.enrolled);
}

export function ActiveSession() {
  const { useTimer, subjects, topics } = useWorkspace();
  const active = useTimer((state) => state.active);
  if (!active) return null;
  return (
    <small className="activeStudy">
      In progress ·{" "}
      {subjects.find((s) => s.id === active.subject)?.title ?? "Study"}
      {active.topic &&
        " / " + (topics.byId.get(active.topic)?.title ?? "Topic unavailable")}
    </small>
  );
}

export function InkRevision({
  topic,
  anchor,
  close,
}: {
  topic: Topic;
  anchor: HTMLElement | null;
  close: (message?: string) => void;
}) {
  const w = useWorkspace(),
    today = useToday(),
    focus = useFocusLink();
  const active = w.useTimer((s) => !!(s.active || s.finish || s.recovered));
  const [mode, setMode] = useState<"overview" | "record" | "correct">(
    "overview",
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [eventId] = useState(() => makeBase().id);
  const schedule = topic.schedule;
  const expected = topic.revisionSeq ?? 0;
  const current = w.topics.byId.get(topic.id);
  const stale =
    !current ||
    !w.topics.leafIds.has(topic.id) ||
    (current.revisionSeq ?? 0) !== expected ||
    current.schedule?.lastEventId !== schedule?.lastEventId ||
    current.schedule?.due !== schedule?.due;
  const history = itemsOf(w.items, "topicReview")
    .filter((l) => l.topic === topic.id)
    .sort((a, b) => b.sequence - a.sequence);
  const latest =
    history[0]?.id === schedule?.lastEventId ? history[0] : undefined;
  const base = {
    topicId: topic.id,
    expected,
    eventId,
    date: today,
    intervals: w.prefs.intervals,
  };
  async function run(fn: () => Promise<void>, message: string) {
    if (busy || stale) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      close(message);
    } catch (e) {
      setBusy(false);
      setError(String(e));
    }
  }
  return (
    <StudyDialog
      title={
        mode === "correct"
          ? "Correct latest revision"
          : mode === "record"
            ? "Record completed revision"
            : "Revision"
      }
      busy={busy}
      anchor={anchor}
      close={() => close()}
    >
      <div className="lessonInk revisionSheet">
        <strong>{topic.title}</strong>
        {stale && !busy ? (
          <p role="alert">
            The revision schedule changed. Close and reopen this topic for the
            latest dates.
          </p>
        ) : mode === "overview" ? (
          <>
            {schedule ? (
              <>
                <p>
                  Next revision · <b>{schedule.due}</b>
                  {schedule.due < today
                    ? " · overdue"
                    : schedule.due === today
                      ? " · today"
                      : ""}
                </p>
                {latest && <details>
                  <summary>Change next revision date</summary>
                  <form className="sf-form" onSubmit={(event) => {
                    event.preventDefault();
                    const date = String(new FormData(event.currentTarget).get("nextDate"));
                    void run(() => w.changeReviewDate(topic, date), "Revision due " + date);
                  }}>
                    <label>Next revision date
                      <input type="date" name="nextDate" defaultValue={schedule.due}
                        min={shiftDay(latest.date, 1)} max={shiftDay(latest.date, MAX_REVIEW_INTERVAL_DAYS)} required />
                    </label>
                    <button className="secondary" disabled={busy}>Save review date</button>
                  </form>
                </details>}
                {active && <ActiveSession />}
                {(active || eligible(topic, today)) && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => {
                      close();
                      focus(
                        active
                          ? undefined
                          : {
                              subject: topic.subject,
                              topic: topic.id,
                              purpose: "Revising",
                            },
                      );
                    }}
                  >
                    <Play size={16} />
                    {active ? "Resume active session" : "Start revision"}
                  </button>
                )}
                {eligible(topic, today) ? (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => setMode("record")}
                  >
                    Record completed revision
                  </button>
                ) : (
                  <p>
                    Already scheduled or reviewed today. You can record another
                    revision tomorrow.
                  </p>
                )}
              </>
            ) : (
              <>
                <p>
                  Your first review will be due tomorrow, {shiftDay(today, 1)}.
                  Scheduling sets learning to Practicing unless you’re already
                  Confident.
                </p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => w.enrollTopic(base),
                      "Revision scheduled for " + shiftDay(today, 1),
                    )
                  }
                >
                  <CalendarPlus size={16} /> Schedule revision
                </button>
              </>
            )}
            {!!history.length && (
              <details>
                <summary>Revision history ({history.length})</summary>
                {history.map((h) => (
                  <section key={h.id}>
                    <b>
                      {h.date} ·{" "}
                      {h.outcome === "Learned" ? "Scheduled" : h.outcome}
                    </b>
                    <p>
                      Next · {h.after.due}
                      {h.minutes ? " · " + h.minutes + " min" : ""}
                    </p>
                    {h.note && <p>{h.note}</p>}
                  </section>
                ))}
                {latest &&
                  (latest.outcome === "Learned" ? (
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Remove the initial revision schedule? Your learning status stays unchanged.",
                          )
                        )
                          void run(
                            () => w.undoEnrollment(topic),
                            "Revision schedule removed.",
                          );
                      }}
                    >
                      Undo enrollment
                    </button>
                  ) : (
                    <button
                      className="secondary"
                      onClick={() => setMode("correct")}
                    >
                      Correct latest review
                    </button>
                  ))}
              </details>
            )}
            <details>
              <summary>Review estimate</summary>
              <form
                className="sf-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const reviewMinutes =
                    Number(new FormData(e.currentTarget).get("estimate")) ||
                    undefined;
                  void run(
                    () => w.save({ ...topic, reviewMinutes }, topic),
                    "Review estimate saved.",
                  );
                }}
              >
                <label>
                  Minutes
                  <input
                    type="number"
                    min={1}
                    max={120}
                    name="estimate"
                    defaultValue={topic.reviewMinutes}
                    placeholder={String(w.prefs.reviewEstimateMinutes)}
                  />
                </label>
                <button className="secondary" disabled={busy}>
                  Save estimate
                </button>
              </form>
            </details>
          </>
        ) : (
          <form
            className="sf-form"
            onSubmit={(e) => {
              e.preventDefault();
              const outcome = REVIEW_OUTCOMES.find(
                (o) =>
                  o ===
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ),
              );
              if (!outcome) return;
              if (mode === "correct") {
                if (
                  !latest ||
                  !confirm(
                    "Replace " +
                      latest.outcome +
                      " with " +
                      outcome +
                      " and recalculate the next revision date?",
                  )
                )
                  return;
                void run(
                  () =>
                    w.correctTopicReview({
                      topicId: topic.id,
                      eventId: latest.id,
                      expected,
                      correctionId: eventId,
                      outcome,
                    }),
                  "Revision corrected.",
                );
              } else {
                const data = new FormData(e.currentTarget);
                void run(
                  () =>
                    w.submitTopicReview({
                      ...base,
                      outcome,
                      minutes: Number(data.get("minutes")) || undefined,
                      note: String(data.get("note") ?? "").trim() || undefined,
                    }),
                  "Revision saved.",
                );
              }
            }}
          >
            {mode === "correct" ? (
              <p>
                {latest?.date} · {latest?.outcome}
              </p>
            ) : (
              <>
                <p>How did it go today? Choose an outcome to save.</p>
                <details>
                  <summary>Optional minutes and notes</summary>
                  <label>
                    Review minutes
                    <input name="minutes" type="number" min={1} max={1440} />
                  </label>
                  <label>
                    Review note
                    <textarea rows={2} name="note" maxLength={500} />
                  </label>
                </details>
              </>
            )}
            <div className="outcomes">
              {REVIEW_OUTCOMES.map((o, i) => {
                const Icon = [Frown, Meh, Smile][i];
                return (
                  <button
                    key={o}
                    value={o}
                    disabled={
                      busy || (mode === "correct" && latest?.outcome === o)
                    }
                  >
                    <Icon size={23} />
                    {o}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setError("");
                setMode("overview");
              }}
            >
              Back
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </StudyDialog>
  );
}
