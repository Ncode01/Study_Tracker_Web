import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { itemsOf, makeBase, PAPERS, type Item } from "./domain";
import { dayKey, shiftDay } from "./calculations";
import { clock, minute } from "./planning";
import type { ScheduledActivity } from "./schedule";
import { StudyDialog, TopicPicker, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import { CoverageForm } from "./coverage";
import { replaceSubjectTopicIds } from "./recording-topic-selection";
import {
  recordingFocusEvidence,
  type RecordingFocusEvidence,
} from "./recording-focus-status";

type Series = Item<"commitment">;
type Rule = Series["rules"][number];
type Outcome = NonNullable<Item<"occurrence">["outcome"]>;
type Occurrence = NonNullable<ScheduledActivity["occurrence"]>;
export const activityLabels: Record<ScheduledActivity["activity"], string> = {
  school: "School routine",
  tuition: "Tuition",
  paper: "Supervised paper",
  "required-recording": "Compulsory recording",
  "optional-recording": "Optional recording",
  revision: "Revision due",
  personal: "Personal commitment",
  travel: "Travel",
  exam: "Exam",
  event: "Event",
};
const outcomeLabels: Record<Outcome, string> = {
  attended: "Attended",
  missed: "Missed",
  written: "Written",
  skipped: "Skipped",
  partial: "Partly watched",
  completed: "Completed",
};
const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const optionalNumber = (data: FormData, key: string) =>
  data.get(key) ? Number(data.get(key)) : undefined;
const optionalText = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim() || undefined;

function MinuteField({
  name,
  label,
  value,
  minimum = 1,
}: {
  name: string;
  label: string;
  value?: number;
  minimum?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        name={name}
        min={minimum}
        max={1440}
        defaultValue={value}
      />
    </label>
  );
}

export function SeriesEditor({
  date,
  occurrence,
  series: seriesProp,
  close,
}: {
  date: string;
  occurrence?: Occurrence;
  series?: Series;
  close: () => void;
}) {
  const { items, subjects, save, remove } = useWorkspace();
  const today = useToday();
  const [base] = useState(makeBase);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const series = seriesProp ?? occurrence?.series;
  const rule = occurrence?.rule ?? series?.rules.at(-1);
  const [weekly, setWeekly] = useState(
    !rule?.until || rule.from !== rule.until,
  );
  const earliest =
    occurrence?.change?.outcome && date <= today ? shiftDay(today, 1) : today;
  const effective =
    !occurrence && rule?.from && rule.from > earliest
      ? rule.from
      : date > earliest
        ? date
        : earliest;
  const hasOccurrences = Boolean(
    series && itemsOf(items, "occurrence").some((entry) => entry.series === series.id),
  );
  const activities = Object.keys(activityLabels).filter(
    (key): key is Series["activity"] =>
      !["school", "exam", "event", "revision"].includes(key),
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const from = String(form.get("from"));
      const start = optionalText(form, "start");
      const estimateMinutes = optionalNumber(form, "travel");
      const beforeMinutes = optionalNumber(form, "before");
      const afterMinutes = optionalNumber(form, "after");
      if (
        !estimateMinutes &&
        (beforeMinutes !== undefined || afterMinutes !== undefined)
      )
        throw Error("Set a travel estimate before assigning travel time.");
      const next: Rule = {
        from,
        until: weekly ? optionalText(form, "until") : from,
        weekday: weekly
          ? optionalNumber(form, "weekday")
          : new Date(from + "T00:00:00Z").getUTCDay() || 7,
        startMinute: start ? minute(start) : undefined,
        durationMinutes: optionalNumber(form, "duration"),
        maximumMinutes: optionalNumber(form, "maximum"),
        fixed: form.has("fixed"),
        hint: optionalText(form, "hint"),
        travel: estimateMinutes
          ? { estimateMinutes, beforeMinutes, afterMinutes }
          : undefined,
      };
      const subject = optionalText(form, "subject");
      const record: Series = {
        ...(series ?? base),
        kind: "commitment",
        track: "al-2028",
        title: series?.title ?? String(form.get("title")),
        activity:
          series?.activity ??
          (String(form.get("activity")) as Series["activity"]),
        subject: series
          ? series.subject
          : subject === "combined-maths"
            ? undefined
            : subject,
        subjectGroup: series
          ? series.subjectGroup
          : subject === "combined-maths"
            ? subject
            : undefined,
        rules: [
          ...(series?.rules.filter((entry) => entry.from < from) ?? []),
          next,
        ],
      };
      await save(record, series ?? null);
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <StudyDialog
      title={
        series ? "Edit this and future occurrences" : "Add academic commitment"
      }
      close={close}
      busy={busy}
    >
      <form className="sf-form" key={series?.id ?? "new"} onSubmit={submit}>
        {series ? (
          <div>
            <p>{series.title}</p>
            <small>{activityLabels[series.activity]}</small>
          </div>
        ) : (
          <>
            <label>
              Title
              <input name="title" required maxLength={200} />
            </label>
            <div className="sf-fields">
              <label>
                Activity
                <select name="activity">
                  {activities.map((activity) => (
                    <option key={activity} value={activity}>
                      {activityLabels[activity]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Subject
                <select name="subject">
                  <option value="">None</option>
                  <option value="combined-maths">Combined Maths</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}
        <div className="sf-fields">
          <label className="sf-inline">
            <input
              type="checkbox"
              checked={weekly}
              onChange={(event) => setWeekly(event.target.checked)}
            />
            Repeats weekly
          </label>
          <label>
            {weekly ? "Effective from" : "Date"}
            <input
              type="date"
              name="from"
              required
              min={earliest}
              defaultValue={effective}
            />
          </label>
          {weekly && (
            <label>
              Ends on
              <input
                type="date"
                name="until"
                defaultValue={
                  rule?.until && rule.until >= effective
                    ? rule.until
                    : undefined
                }
              />
            </label>
          )}
        </div>
        <div className="sf-fields">
          {weekly && (
            <label>
              Weekday
              <select
                name="weekday"
                defaultValue={
                  rule
                    ? (rule.weekday ?? "")
                    : new Date(date + "T00:00:00Z").getUTCDay() || 7
                }
              >
                <option value="">Unconfirmed</option>
                {weekdays.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Start time
            <input
              type="time"
              name="start"
              defaultValue={
                rule?.startMinute !== undefined ? clock(rule.startMinute) : ""
              }
            />
          </label>
        </div>
        <div className="sf-fields">
          <MinuteField
            name="duration"
            label="Estimated minutes"
            value={rule?.durationMinutes}
          />
          <MinuteField
            name="maximum"
            label="Upper estimate (minutes)"
            value={rule?.maximumMinutes}
          />
        </div>
        <label>
          Timing note
          <input name="hint" maxLength={200} defaultValue={rule?.hint} />
        </label>
        <label className="sf-inline">
          <input
            type="checkbox"
            name="fixed"
            defaultChecked={rule?.fixed ?? true}
          />{" "}
          Fixed commitment
        </label>
        <details open={rule?.travel !== undefined}>
          <summary>Travel estimate</summary>
          <div className="sf-fields">
            <MinuteField
              name="travel"
              label="Total travel minutes"
              value={rule?.travel?.estimateMinutes}
            />
            <MinuteField
              name="before"
              label="Confirmed minutes before"
              value={rule?.travel?.beforeMinutes}
              minimum={0}
            />
            <MinuteField
              name="after"
              label="Confirmed minutes after"
              value={rule?.travel?.afterMinutes}
              minimum={0}
            />
          </div>
        </details>
        {hasOccurrences && (
          <small>
            This commitment has recorded occurrences. Set an end date to stop future sessions.
          </small>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          {series && (
            <button
              type="button"
              className="secondary"
              disabled={busy || hasOccurrences}
              title={
                hasOccurrences
                  ? "Recorded occurrences exist for this commitment; set an end date instead."
                  : undefined
              }
              onClick={async () => {
                if (!confirm("Delete this recurring commitment?")) return;
                setBusy(true);
                setError("");
                try {
                  await remove([series.id]);
                  close();
                } catch (failure) {
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : String(failure),
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete commitment
            </button>
          )}
          <button type="submit" className="primary" disabled={busy}>
            Save commitment
          </button>
        </footer>
      </form>
    </StudyDialog>
  );
}

export function occurrenceStatus(
  activity: ScheduledActivity,
  assessment?: Item<"assessment">,
  focusEvidence?: RecordingFocusEvidence,
  effectiveChange = activity.occurrence?.change,
) {
  const occurrence = effectiveChange;
  if (focusEvidence?.status === "conflict")
    return occurrence?.cancelled
      ? "Focus completion conflicts with cancellation · review history"
      : "Focus completion conflicts with skipped outcome · review history";
  if (focusEvidence?.status === "manual-completed-needs-review")
    return "Completed manually · linked Focus evidence needs review";
  if (focusEvidence?.status === "needs-review")
    return "Linked Focus evidence needs review";
  if (occurrence?.cancelled) return "Cancelled";
  if (assessment) return [
    assessment.score === undefined ? "Written · marks pending" : "Marks recorded",
    assessment.correction?.completedOn ? "Corrections completed" : assessment.correction ? "Corrections pending" : undefined,
  ].filter(Boolean).join(" · ");
  if (occurrence?.outcome === "written") return "Written · marks pending";
  if (focusEvidence?.status === "focus-completed") return "Completed in Focus";
  if (focusEvidence?.status === "focus-viewing") return "Viewing recorded in Focus";
  if (occurrence?.outcome) return outcomeLabels[occurrence.outcome];
  if (activity.activity === "tuition" && activity.date <= dayKey()) return "Attendance unreported";
  if (activity.startMinute !== undefined)
    return activity.fixed ? "Fixed" : "Scheduled";
  return "Time unconfirmed";
}

export function OccurrenceEditor({
  activity,
  editSeries,
  close,
}: {
  activity: ScheduledActivity & { occurrence: Occurrence };
  editSeries: () => void;
  close: () => void;
}) {
  const { items, subjects, topics, save, saveAcademic, edit } = useWorkspace();
  const today = useToday();
  const { series, originalDate } = activity.occurrence;
  const [savedOccurrence, setSavedOccurrence] = useState<Item<"occurrence">>();
  const change = savedOccurrence ?? activity.occurrence.change;
  const focusEvidence = recordingFocusEvidence(
    activity.id,
    change,
    series,
    itemsOf(items, "session"),
    subjects,
    itemsOf(items, "topic"),
  );
  const [base] = useState(makeBase);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [coverage, setCoverage] = useState<{ subject: Item<"subject">; occurrence: Item<"occurrence"> }>();
  const recording = series.activity.endsWith("recording");
  const past = activity.date <= today || Boolean(change?.outcome);
  const [topicIds, setTopicIds] = useState(change?.topicIds ?? []);
  const [viewingDate, setViewingDate] = useState(
    change?.outcome === "completed" ? (change.outcomeOn ?? today) : today,
  );
  const viewing =
    change?.execution ??
    (change?.outcomeOn && change.actualMinutes
      ? [{ date: change.outcomeOn, minutes: change.actualMinutes }]
      : []);
  const outcomes: Outcome[] =
    series.activity === "tuition"
      ? ["attended", "missed"]
      : series.activity === "paper"
        ? ["written", "missed", "skipped"]
        : recording
          ? ["partial", "completed", "skipped"]
          : ["completed"];
  const [outcome, setOutcome] = useState<Outcome | "">(change?.outcome ?? "");
  const result = itemsOf(items, "assessment").find(
    (a) => a.occurrence === activity.id,
  );
  const linkedCoverage = itemsOf(items, "lesson").some(
    (lesson) => lesson.occurrence === activity.id,
  );
  const options = subjects.filter(
    (subject) =>
      subject.id === series.subject ||
      (series.subjectGroup === "combined-maths" &&
        /^(Pure|Applied) Mathematics$/i.test(subject.title)),
  );
  const retainedOutOfGroupTopics = topicIds.filter((id) => {
    const topicSubject = topics.byId.get(id)?.subject;
    return !topicSubject || !options.some((subject) => subject.id === topicSubject);
  });
  if (coverage)
    return (
      <CoverageForm
        subject={coverage.subject}
        lesson={itemsOf(items, "lesson").find(
          (l) => l.occurrence === coverage.occurrence.id && l.subject === coverage.subject.id,
        )}
        occurrence={coverage.occurrence}
        grouped={series.subjectGroup === "combined-maths"}
        close={() => setCoverage(undefined)}
      />
    );
  async function store(patch: Partial<Item<"occurrence">>, keepOpen?: (saved: Item<"occurrence">) => void) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const occurrence: Item<"occurrence"> = {
        ...(change ?? base), kind: "occurrence", id: activity.id,
        track: "al-2028", series: series.id, originalDate, ...patch,
      };
      if (series.activity === "paper" && occurrence.outcome === "written" && !result) {
        await saveAcademic([
          occurrence,
          {
            ...base, kind: "assessment", track: "al-2028", id: "result-" + occurrence.id,
            title: series.title, subject: series.subject, occurrence: occurrence.id,
            paper: PAPERS[0], date: occurrence.outcomeOn!, correction: {},
          },
        ], change ? [change] : []);
      } else if (result && occurrence.outcome === "written" && occurrence.outcomeOn !== result.date) {
        await saveAcademic([occurrence, { ...result, date: occurrence.outcomeOn! }], [change!, result]);
      } else {
        await save(occurrence, change ?? null);
      }
      if (keepOpen) {
        setSavedOccurrence(occurrence);
        keepOpen(occurrence);
      } else close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }
  function updateSubjectTopics(subjectId: string, ids: string[]) {
    try {
      setTopicIds(replaceSubjectTopicIds(
        topicIds,
        subjectId,
        ids,
        (id) => topics.byId.get(id)?.subject,
      ));
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(
      event.currentTarget,
      (event.nativeEvent as SubmitEvent).submitter,
    );
    if (form.get("action") === "schedule") {
      const start = optionalText(form, "start");
      const date = String(form.get("date"));
      void store({
        resource: optionalText(form, "resource") ?? change?.resource,
        placement: {
          date,
          startMinute: start ? minute(start) : undefined,
          durationMinutes: optionalNumber(form, "duration"),
        },
      });
    } else {
      const outcomeDate = String(form.get("outcomeDate") ?? "");
      const actual = optionalNumber(form, "actual");
      if (recording) {
        const execution = new Map(
          viewing.map((entry) => [entry.date, entry.minutes]),
        );
        if (actual === 0) execution.delete(outcomeDate);
        else if (actual !== undefined) execution.set(outcomeDate, actual);
        const entries = [...execution.entries()]
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([date, minutes]) => ({ date, minutes }));
        void store({
          outcome: outcome || undefined,
          outcomeOn: outcome
            ? [outcomeDate, entries.at(-1)?.date ?? ""].sort().at(-1)
            : undefined,
          actualMinutes: undefined,
          execution: outcome && outcome !== "skipped" && entries.length ? entries : undefined,
        });
        return;
      }
      void store({
        outcome: outcome || undefined,
        outcomeOn: outcome ? outcomeDate : undefined,
        actualMinutes: outcome && outcome !== "missed" && outcome !== "skipped" ? actual : undefined,
      });
    }
  }
  return (
    <StudyDialog title={activity.title} close={close} busy={busy}>
      <div className="sf-stack">
        <p>{occurrenceStatus(activity, result, focusEvidence, change)}</p>
        {focusEvidence.status === "focus-completed" && (
          <p role="status">
            Focus saved this completion and its linked evidence. Recording the viewing again is optional history only.
          </p>
        )}
        {focusEvidence.status === "needs-review" && (
          <p role="status">
            The linked Focus record is preserved and needs review because its historical metadata is missing or incompatible.
          </p>
        )}
        {focusEvidence.status === "manual-completed-needs-review" && (
          <p role="status">
            The manual completion remains recorded. The linked Focus record is preserved and needs review because its historical metadata is missing or incompatible.
          </p>
        )}
        {(!change?.outcome || change.outcome === "partial") &&
          !change?.cancelled &&
          !focusEvidence.hasResolvedLinkedSession && (
            <form className="sf-form" onSubmit={submit}>
              <div className="sf-fields">
                <label>
                  Date
                  <input
                    type="date"
                    name="date"
                    required
                    defaultValue={activity.date}
                  />
                </label>
                <label>
                  Start time
                  <input
                    type="time"
                    name="start"
                    defaultValue={
                      activity.startMinute !== undefined
                        ? clock(activity.startMinute)
                        : ""
                    }
                  />
                </label>
                <MinuteField
                  name="duration"
                  label="Planned minutes"
                  value={activity.durationMinutes}
                />
              </div>
              {recording && <label>Recording URL
                <input type="url" name="resource" defaultValue={change?.resource} />
              </label>}
              <button
                type="submit"
                name="action"
                value="schedule"
                className="primary"
                disabled={busy}
              >
                Save this occurrence
              </button>
            </form>
          )}
        {past && !change?.cancelled && (
          <form className="sf-form" onSubmit={submit}>
            <div className="sf-fields">
              <label>
                Outcome
                <select
                  value={outcome}
                  onChange={(event) =>
                    setOutcome(event.target.value as Outcome | "")
                  }
                  disabled={!!result}
                >
                  <option value="">Unrecorded</option>
                  {outcomes.map((value) => (
                    <option key={value} value={value}>
                      {outcomeLabels[value]}
                    </option>
                  ))}
                </select>
              </label>
              {outcome && (
                <>
                  <label>
                    {recording ? "Viewing date" : "Actual date"}
                    <input
                      name="outcomeDate"
                      type="date"
                      required
                      max={today}
                      value={recording ? viewingDate : undefined}
                      onChange={
                        recording
                          ? (event) => setViewingDate(event.target.value)
                          : undefined
                      }
                      defaultValue={
                        recording
                          ? undefined
                          : (change?.outcomeOn ?? activity.date)
                      }
                      readOnly={!!result || linkedCoverage}
                    />
                  </label>
                  {outcome !== "missed" && outcome !== "skipped" && (
                    <MinuteField
                      key={recording ? viewingDate : undefined}
                      name="actual"
                      label={
                        recording
                          ? "Minutes watched that day"
                          : "Actual minutes in total"
                      }
                      minimum={recording ? 0 : 1}
                      value={
                        recording
                          ? viewing.find((entry) => entry.date === viewingDate)
                              ?.minutes
                          : change?.actualMinutes
                      }
                    />
                  )}
                </>
              )}
            </div>
            {recording && viewing.length > 0 && (
              <p>
                <small>
                  {viewing
                    .map(({ date, minutes }) => date + " · " + minutes + " min")
                    .join(", ")}
                </small>
              </p>
            )}
            <button type="submit" className="secondary" disabled={busy}>
              Save outcome
            </button>
          </form>
        )}
        {recording && options.length > 0 && !change?.cancelled && (
          <details>
            <summary>Recording topics</summary>
            {retainedOutOfGroupTopics.length > 0 && (
              <p role="status">
                Existing topics outside these eligible subjects are preserved: {retainedOutOfGroupTopics
                  .map((id) => topics.byId.get(id)?.title ?? id)
                  .join(", ")}. Normal scope validation still applies when saving.
              </p>
            )}
            {options.map((subject) => (
              <section key={subject.id} aria-label={subject.title}>
                <h3>{subject.title}</h3>
                <TopicPicker
                  subject={subject.id}
                  topics={topics}
                  selected={topicIds.filter((id) => topics.byId.get(id)?.subject === subject.id)}
                  setSelected={(ids) => updateSubjectTopics(subject.id, ids)}
                />
              </section>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() =>
                void store({ topicIds: topicIds.length ? topicIds : undefined })
              }
            >
              Save recording topics
            </button>
          </details>
        )}
        {recording &&
          (focusEvidence.status === "manual-completed" ||
            focusEvidence.status === "manual-completed-needs-review" ||
            focusEvidence.status === "focus-completed" ||
            focusEvidence.status === "conflict") &&
          focusEvidence.reviewTopicIds.map((id) => {
            const topic = topics.byId.get(id);
            return topic && !topic.archived ? (
              <Link key={id} to={"/syllabus/" + topic.subject + "?topic=" + id}>
                Review {topic.title}
              </Link>
            ) : null;
          })}
        <div className="actions">
          {series.activity === "tuition" && past &&
            !change?.cancelled &&
            options.map((subject) => (
              <button
                type="button"
                key={subject.id}
                className="secondary"
                disabled={busy}
                onClick={() => {
                  if (change) setCoverage({ subject, occurrence: change });
                  else void store({}, (occurrence) => setCoverage({ subject, occurrence }));
                }}
              >
                Coverage{options.length > 1 ? " · " + subject.title : ""}
              </button>
            ))}
          {result ? (
            <Link to={"/progress?tab=assessments#assessment-" + result.id}>
              Open result in Notebook
            </Link>
          ) : (
            change?.outcome === "written" && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  close();
                  edit("assessment", {
                    occurrence: change.id,
                    subject: series.subject,
                    date: change.outcomeOn,
                    subjectGroup: series.subjectGroup,
                  });
                }}
              >
                Record marks
              </button>
            )
          )}
          {(!change?.outcome &&
            (!focusEvidence.hasResolvedLinkedSession || change?.cancelled)) && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                if (
                  !change?.placement ||
                  confirm("Cancel this occurrence and clear its custom time?")
                )
                  void store({
                    cancelled: change?.cancelled ? undefined : true,
                    placement: undefined,
                  });
              }}
            >
              {change?.cancelled
                ? "Restore occurrence"
                : "Cancel this occurrence"}
            </button>
          )}
          <button type="button" className="secondary" onClick={editSeries}>
            Edit this and future
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </StudyDialog>
  );
}
