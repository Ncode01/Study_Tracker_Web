import { InkSelect } from "./ink";
import { profileFor } from "./pilot";
import { useRef, useState, type FormEvent } from "react";
import { examMetrics, type TopicIndex } from "./al";
import { makeBase, type Item } from "./domain";
import { StudyDialog, TopicPicker } from "./study-ui";
import { useWorkspace } from "./workspace";

export function ExamSummary({
  exam,
  topics,
  today,
}: {
  exam: Item<"exam">;
  topics: TopicIndex;
  today: string;
}) {
  const metrics = examMetrics(exam, topics, today);
  return (
    <div className="sf-exam-summary">
      <strong>{exam.title}</strong>
      <p>
        {exam.series && exam.series + " · "}
        {exam.date ?? "Date unknown"}
        {exam.dateStatus === "tentative" && " · Tentative date"}
        {exam.time && " · " + exam.time}
        {metrics.days !== undefined &&
          metrics.days >= 0 &&
          " · " + (metrics.days ? metrics.days + " days left" : "Today")}
      </p>
      <p>
        {exam.scopeStatus === "unknown"
          ? "Scope unknown"
          : (exam.scopeStatus === "confirmed"
              ? "Confirmed scope"
              : "Tentative scope") +
            " · " +
            metrics.count +
            (metrics.count === 1 ? " topic" : " topics")}
      </p>
      {metrics.confidence !== undefined && (
        <p>
          Topics marked confident {metrics.counts.Confident}/{metrics.active} ·{" "}
          {metrics.due} due
        </p>
      )}
      {metrics.active > 0 && (
        <p>
          {metrics.counts["Not started"]} not started ·{" "}
          {metrics.counts.Learning} learning · {metrics.counts.Practicing}{" "}
          practicing
        </p>
      )}
      {metrics.unavailable > 0 && (
        <p role="status">
          {metrics.unavailable} unavailable topic references. Review the scope.
        </p>
      )}
    </div>
  );
}

export function ExamForm({
  subject,
  exam,
  close,
  saved,
  metadataOnly = false,
}: {
  subject: Item<"subject">;
  exam?: Item<"exam">;
  close: () => void;
  saved: (id: string) => void;
  metadataOnly?: boolean;
}) {
  const { topics, saveExam, username } = useWorkspace();
  const [scopeStatus, setScopeStatus] = useState<Item<"exam">["scopeStatus"]>(
    exam?.scopeStatus ?? "unknown",
  );
  const [dateStatus, setDateStatus] = useState<string>(exam?.dateStatus ?? "");
  const [ids, setIds] = useState(exam?.topicIds ?? []);
  const original = useRef(exam).current;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const base = useRef(exam ?? makeBase());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (
      profileFor(username) &&
      scopeStatus === "unknown" &&
      ids.length &&
      !confirm("Clear all included topics and mark the scope unknown?")
    )
      return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) =>
      String(data.get(name) ?? "").trim() || undefined;
    const duration = value("durationMinutes");
    if (scopeStatus !== "unknown" && !ids.length) {
      setError("Select at least one topic for this scope.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveExam(
        {
          ...base.current,
          kind: "exam",
          track: "al-2028",
          subject: subject.id,
          title: value("title") ?? "",
          series: value("series"),
          date: value("date"),
          dateStatus: value("date") ? value("dateStatus") as Item<"exam">["dateStatus"] : undefined,
          time: value("time"),
          durationMinutes:
            duration === undefined ? undefined : Number(duration),
          scopeStatus,
          topicIds: scopeStatus === "unknown" ? [] : ids,
          notes: value("notes"),
          archived: metadataOnly ? original?.archived : data.has("archived"),
        },
        original,
      );
      saved(base.current.id);
      close();
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <StudyDialog
      title={
        metadataOnly
          ? "Edit exam details"
          : exam
            ? "Edit exam scope"
            : "Exam scope"
      }
      close={close}
      busy={busy}
    >
      <form className="sf-form" onSubmit={submit}>
        <div className="sf-fields">
          <label>
            Title
            <input
              name="title"
              required
              maxLength={200}
              defaultValue={exam?.title}
            />
          </label>
          <label>
            Series
            <input name="series" maxLength={100} defaultValue={exam?.series} />
          </label>
          <label>
            Date
            <input type="date" name="date" defaultValue={exam?.date} />
          </label>
          <label>
            Date confidence
            {username === "nadula" ? (
              <InkSelect
                label="Date confidence"
                name="dateStatus"
                value={dateStatus}
                items={[
                  { value: "", label: "Unspecified" },
                  { value: "tentative", label: "Tentative" },
                  { value: "confirmed", label: "Confirmed" },
                ]}
                onValue={setDateStatus}
              />
            ) : (
              <select
                name="dateStatus"
                value={dateStatus}
                onChange={(event) => setDateStatus(event.target.value)}
              >
                <option value="">Unspecified</option>
                <option value="tentative">Tentative</option>
                <option value="confirmed">Confirmed</option>
              </select>
            )}
          </label>

          <label>
            Time
            <input type="time" name="time" defaultValue={exam?.time} />
          </label>
          <label>
            Duration in minutes (optional)
            <input
              type="number"
              name="durationMinutes"
              min={1}
              max={1440}
              defaultValue={exam?.durationMinutes}
            />
          </label>
          <label>
            Scope certainty
            {username === "nadula" ? (
              <InkSelect
                label="Scope certainty"
                items={[
                  {
                    value: "unknown",
                    label: "Unknown",
                    disabled: metadataOnly && !!ids.length,
                  },
                  {
                    value: "tentative",
                    label: "Tentative",
                    disabled: metadataOnly && !ids.length,
                  },
                  {
                    value: "confirmed",
                    label: "Confirmed",
                    disabled: metadataOnly && !ids.length,
                  },
                ]}
                value={scopeStatus}
                onValue={(v) => setScopeStatus(v as typeof scopeStatus)}
              />
            ) : (
              <select
                value={scopeStatus}
                onChange={(event) =>
                  setScopeStatus(event.target.value as typeof scopeStatus)
                }
              >
                <option value="unknown">Unknown</option>
                <option value="tentative">Tentative</option>
                <option value="confirmed">Confirmed</option>
              </select>
            )}
          </label>
        </div>
        {metadataOnly ? (
          <p>
            {ids.length} included topics will stay unchanged. Use the flags in
            Studies to adjust scope.
          </p>
        ) : (
          scopeStatus !== "unknown" && (
            <TopicPicker
              subject={subject.id}
              topics={topics}
              selected={ids}
              setSelected={setIds}
            />
          )
        )}
        <label>
          Exam notes
          <textarea name="notes" maxLength={500} defaultValue={exam?.notes} />
        </label>
        {exam && !metadataOnly && (
          <label className="sf-inline">
            <input
              type="checkbox"
              name="archived"
              defaultChecked={exam.archived}
            />{" "}
            Archive exam
          </label>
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
          <button className="primary" disabled={busy}>
            Save exam
          </button>
        </footer>
      </form>
    </StudyDialog>
  );
}
