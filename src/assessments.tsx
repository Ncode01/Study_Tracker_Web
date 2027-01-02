import { InkSelect, options } from "./ink";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import {
  PAPERS,
  TERMS,
  itemSchema,
  itemsOf,
  makeBase,
  type Item,
} from "./domain";
import { StudyDialog, TopicPicker, useToday } from "./study-ui";
import { useWorkspace, type Draft } from "./workspace";
import { subjectGroup } from "./notebook-data";
import { palette } from "./pilot";
import { csv } from "./records";
import { AssessmentChart } from "./dashboard";
import { dayKey } from "./calculations";
import { suggestedCorrectionMinutes } from "./academic-workload";

const percent = (score?: number, max?: number) =>
  score === undefined || max === undefined ? "" : Number(((score / max) * 100).toFixed(2)) + "%";
type Assessment = Item<"assessment">;
type AssessmentMistakeContext = Pick<Assessment, "track" | "subject" | "id">;

export function assessmentMistakeContext(
  assessment: AssessmentMistakeContext,
): { track: Assessment["track"]; subject: string; assessment: string } | undefined {
  return assessment.subject
    ? {
        track: assessment.track,
        subject: assessment.subject,
        assessment: assessment.id,
      }
    : undefined;
}

export function AssessmentEditor({
  draft,
  close,
}: {
  draft: Draft;
  close: () => void;
}) {
  const { items, topics, save } = useWorkspace();
  const today = useToday();
  const [base] = useState(makeBase);
  const record = draft.record?.kind === "assessment" ? draft.record : undefined;
  const occurrenceId =
    record?.occurrence ?? (draft.defaults?.occurrence as string | undefined);
  const occurrence = itemsOf(items, "occurrence").find(
    (entry) => entry.id === occurrenceId,
  );
  const series = itemsOf(items, "commitment").find(
    (entry) => entry.id === occurrence?.series,
  );
  const aggregatePaper = series?.subjectGroup === "combined-maths";
  const legacy = !!record && !record.paper;
  const subjects = itemsOf(items, "subject")
    .filter(
      (entry) =>
        !aggregatePaper || /^(Pure|Applied) Mathematics$/i.test(entry.title),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  const [subject, setSubject] = useState(
    record?.subject ?? String(draft.defaults?.subject ?? ""),
  );
  const [paper, setPaper] = useState(
    record?.paper ?? (legacy ? "" : PAPERS[0]),
  );
  const [score, setScore] = useState(String(record?.score ?? ""));
  const [max, setMax] = useState(String(record?.maximum ?? 100));
  const [ids, setIds] = useState<string[]>(
    () =>
      record?.topicIds ??
      (record?.topic
        ? [record.topic]
        : ((draft.defaults?.topicIds as string[]) ?? [])),
  );
  const [term, setTerm] = useState<string>(record?.term ?? "");
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const termTest = paper && paper !== PAPERS[0];
  const completedOn = record?.correction?.completedOn;
  const latestWrittenDate =
    completedOn && completedOn < today ? completedOn : today;
  return (
    <StudyDialog
      title={record ? "Edit assessment" : "Record assessment"}
      close={close}
      busy={busy}
    >
      <form
        className="sf-form paperForm"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const missing =
            paper && !subject && !aggregatePaper
              ? "Subject"
              : termTest && !term
                ? "Term"
                : "";
          if (missing) {
            setError(
              "Choose " + (missing === "Term" ? "a term" : "a subject") + ".",
            );
            e.currentTarget
              .querySelector<HTMLButtonElement>(
                '[aria-label="' + missing + '"]',
              )
              ?.focus();
            return;
          }
          if (score !== "" && (Number(max) <= 0 || Number(score) > Number(max))) {
            setError("Check the score and maximum.");
            e.currentTarget
              .querySelector<HTMLInputElement>(
                Number(max) <= 0 ? "[name=maximum]" : "[name=score]",
              )
              ?.focus();
            return;
          }
          setBusy(true);
          setError("");
          try {
            const data = new FormData(e.currentTarget);
            const number = (key: string) =>
              data.get(key) ? Number(data.get(key)) : undefined;
            const date = occurrence?.outcomeOn ?? String(data.get("date"));
            const term = termTest ? String(data.get("term")) : undefined;
            const title =
              occurrence && series
                ? series.title
                : paper
                  ? [
                      paper,
                      term,
                      subjects.find((s) => s.id === subject)?.title,
                      date,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                      .slice(0, 200)
                  : record?.title;
            const result = itemSchema.safeParse({
              ...base,
              ...record,
              id: occurrenceId
                ? "result-" + occurrenceId
                : (record?.id ?? base.id),
              kind: "assessment",
              track: "al-2028",
              title,
              subject: subject || undefined,
              occurrence: occurrenceId,
              date,
              paper: paper || undefined,
              term,
              score: score === "" ? undefined : Number(score),
              maximum: score === "" ? undefined : Number(max),
              correction: record
                ? record.correction
                : paper === PAPERS[0]
                  ? {}
                  : undefined,
              notes: data.get("notes") || undefined,
              minutes: occurrenceId ? undefined : number("minutes"),
              correct: number("correct"),
              incorrect: number("incorrect"),
              unanswered: number("unanswered"),
              source: data.get("source") || undefined,
              topic:
                record && !changed
                  ? record.topic
                  : ids.length === 1
                    ? ids[0]
                    : undefined,
              topicIds:
                record && !changed
                  ? record.topicIds
                  : ids.length
                    ? ids
                    : undefined,
            });
            if (!result.success)
              throw Error(result.error.issues.map((i) => i.message).join(" "));
            await save(result.data, record ?? null);
            close();
          } catch (e) {
            setError(String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="sf-fields">
          {occurrenceId ? (
            <p>Scheduled paper · {series?.title}</p>
          ) : (
            <label>
              Assessment category
              <InkSelect
                label="Assessment category"
                value={paper}
                items={[
                  ...(legacy ? [{ value: "", label: "Unclassified" }] : []),
                  ...options(PAPERS),
                ]}
                onValue={(v) => {
                  setPaper(v);
                  if (!v || v === PAPERS[0]) setTerm("");
                }}
              />
            </label>
          )}
          {series?.subject ? (
            <p>
              {subjects.find((entry) => entry.id === series.subject)?.title}
            </p>
          ) : (
            <label>
              Subject
              <InkSelect
                label="Subject"
                value={subject}
                required={!!paper && !aggregatePaper}
                items={[
                  {
                    value: "",
                    label: aggregatePaper ? "Combined Maths" : "Choose subject",
                  },
                  ...subjects.map((s) => ({ value: s.id, label: s.title })),
                ]}
                onValue={(v) => {
                  setSubject(v);
                  setIds([]);
                  setChanged(true);
                }}
              />
            </label>
          )}
        </div>
        <div className="sf-fields">
          {termTest && (
            <label>
              Term
              <InkSelect
                label="Term"
                name="term"
                value={term}
                required
                items={[
                  { value: "", label: "Choose term", disabled: true },
                  ...options(TERMS),
                ]}
                onValue={setTerm}
              />
            </label>
          )}
          <label>
            Date written
            <input
              type="date"
              name="date"
              max={latestWrittenDate}
              required
              defaultValue={occurrence?.outcomeOn ?? record?.date ?? today}
              readOnly={!!occurrenceId}
            />
          </label>
        </div>
        <div className="sf-fields">
          <label>
            Marks received
            <input
              type="number"
              step="any"
              min={0}
              name="score"
              max={Number(max) > 0 ? max : undefined}
              value={score}
              onChange={(e) => setScore(e.target.value)}
            />
          </label>
          <label>
            Maximum marks
            <input
              type="number"
              step="any"
              min={0}
              required={score !== ""}
              name="maximum"
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </label>
          <output>
            {score !== "" &&
            Number(score) >= 0 &&
            Number(score) <= Number(max) &&
            Number(max) > 0
              ? percent(Number(score), Number(max))
              : "—"}
          </output>
        </div>
        {Number(max) <= 0 && max !== "" ? (
          <small role="alert">Maximum marks must be positive.</small>
        ) : Number(score) > Number(max) && max !== "" ? (
          <small role="alert">Marks cannot exceed the maximum.</small>
        ) : null}
        <details>
          <summary>More options</summary>
          <div className="sf-stack">
            <div className="sf-fields">
              {(occurrenceId
                ? (["correct", "incorrect", "unanswered"] as const)
                : (["correct", "incorrect", "unanswered", "minutes"] as const)
              ).map((k) => (
                <label key={k}>
                  {k[0].toUpperCase() + k.slice(1)}
                  <input
                    type="number"
                    name={k}
                    defaultValue={record?.[k]}
                    min={k === "minutes" ? 1 : 0}
                  />
                </label>
              ))}
            </div>
            <label>
              Source
              <input
                name="source"
                maxLength={200}
                defaultValue={record?.source}
              />
            </label>
            <label>
              Notes
              <textarea name="notes" defaultValue={record?.notes} />
            </label>
            {subject && (
              <TopicPicker
                key={subject}
                subject={subject}
                topics={topics}
                selected={ids}
                setSelected={(next) => {
                  setChanged(true);
                  setIds(next);
                }}
              />
            )}
          </div>
        </details>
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
            {busy ? "Saving…" : "Save assessment"}
          </button>
        </footer>
      </form>
    </StudyDialog>
  );
}

export function CorrectionEditor({
  assessment,
  close,
  captureMistake,
}: {
  assessment: Assessment;
  close: () => void;
  captureMistake?: (mistake?: Item<"mistake">) => void;
}) {
  const { save, items } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [durationChanged, setDurationChanged] = useState(false);
  const mistakes = itemsOf(items, "mistake").filter(
    (mistake) => mistake.assessment === assessment.id,
  );
  const task = itemsOf(items, "task").find(
    (entry) => entry.assessment === assessment.id,
  );
  return (
    <StudyDialog title="Paper corrections" close={close} busy={busy}>
      <form
        className="sf-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const form = new FormData(
            event.currentTarget,
            (event.nativeEvent as SubmitEvent).submitter,
          );
          const duration = form.get("duration");
          const completedOn =
            form.get("action") === "finish" ? dayKey() : undefined;
          if (completedOn && assessment.date > completedOn) {
            setError(
              "This paper is dated in the future. Check Date written before finishing corrections.",
            );
            return;
          }
          setBusy(true);
          setError("");
          try {
            await save(
              {
                ...assessment,
                correction: {
                  minutes: task
                    ? assessment.correction?.minutes
                    : duration
                      ? Number(duration)
                      : undefined,
                  completedOn,
                },
              },
              assessment,
            );
            close();
          } catch (failure) {
            setError(
              failure instanceof Error ? failure.message : String(failure),
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <p>{assessment.title}</p>
        {mistakes.length > 0 && (
          <ul>
            {mistakes.map((mistake) => (
              <li key={mistake.id}>
                {mistake.question ?? mistake.title}
                {assessmentMistakeContext(assessment) && captureMistake && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy || durationChanged}
                    onClick={() => captureMistake(mistake)}
                  >
                    Edit mistake
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {assessmentMistakeContext(assessment) && captureMistake && (
          <div className="actions">
            <button
              type="button"
              className="secondary"
              disabled={busy || durationChanged}
              onClick={() => captureMistake()}
            >
              Record mistake for this paper
            </button>
          </div>
        )}
        {task ? (
          <p>
            Planner estimate
            {task.minutes ? " · " + task.minutes + " min" : " unconfirmed"}
          </p>
        ) : (
          <label>
            Correction duration (minutes, optional)
            <input
              type="number"
              name="duration"
              min={1}
              max={1440}
              defaultValue={suggestedCorrectionMinutes(assessment, mistakes)}
              disabled={busy}
              onChange={() => setDurationChanged(true)}
            />
          </label>
        )}
        {durationChanged && captureMistake && (
          <p role="status">
            Save the changed correction duration before opening mistake capture.
          </p>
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
          <Link
            className="secondary"
            onClick={close}
            to={"/planner?correction=" + assessment.id}
          >
            {task ? "Edit correction plan" : "Plan correction"}
          </Link>
          {!task && (
            <button type="submit" className="secondary" disabled={busy}>
              Save duration
            </button>
          )}
          <button
            type="submit"
            name="action"
            value="finish"
            className="primary"
            disabled={busy}
          >
            Finish without recording time
          </button>
        </footer>
      </form>
    </StudyDialog>
  );
}

export function Results() {
  const [trends, setTrends] = useState(false);
  const { items, edit, removeRecord } = useWorkspace();
  const [subject, setSubject] = useState("");
  const [paper, setPaper] = useState("");
  const [term, setTerm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState<Assessment>();
  const [queuedMistake, setQueuedMistake] = useState<{
    assessment: Assessment;
    mistake?: Item<"mistake">;
  }>();
  const handledQueuedMistake = useRef(false);
  const { hash } = useLocation();
  useEffect(() => {
    if (correctionDraft || !queuedMistake || handledQueuedMistake.current) return;
    handledQueuedMistake.current = true;
    const next = queuedMistake;
    setQueuedMistake(undefined);
    const context = assessmentMistakeContext(next.assessment);
    if (context) edit("mistake", context, next.mistake);
  }, [correctionDraft, queuedMistake, edit]);
  useEffect(() => {
    if (hash.startsWith("#assessment-"))
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, items]);
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const name = (a: Assessment) =>
    subjects.find((s) => s.id === a.subject)?.title ?? "Subject unrecorded";
  const rows = itemsOf(items, "assessment")
    .filter(
      (a) =>
        (!subject ||
          (subject === "maths"
            ? subjectGroup(a.subject) === "Maths"
            : subject === a.subject)) &&
        (!paper || (a.paper ?? "legacy") === paper) &&
        (!term || term === a.term),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.created.localeCompare(a.created),
    );
  const legacyWritten = itemsOf(items, "occurrence").flatMap((occurrence) => {
    if (occurrence.outcome !== "written" || itemsOf(items, "assessment").some((item) => item.occurrence === occurrence.id)) return [];
    const series = itemsOf(items, "commitment").find(({ id }) => id === occurrence.series);
    if (!series || (paper && paper !== PAPERS[0]) || term ||
        (subject && (subject === "maths" ? !series.subjectGroup && subjectGroup(series.subject) !== "Maths" : subject !== series.subject))) return [];
    return [{ occurrence, series }];
  });
  return (
    <section className="results">
      <header>
        <h2>Assessment history</h2>
        <button
          type="button"
          className="primary"
          onClick={() =>
            edit("assessment", { subject: subject === "maths" ? "" : subject })
          }
        >
          <Plus size={18} />
          Record assessment
        </button>
      </header>
      <div className="resultFilters">
        <label>
          Category
          <InkSelect
            label="Category"
            value={paper}
            items={[
              { value: "", label: "All categories" },
              ...options(PAPERS),
              { value: "legacy", label: "Unclassified" },
            ]}
            onValue={(v) => {
              setPaper(v);
              setTerm("");
            }}
          />
        </label>
        <label>
          Subject
          <InkSelect
            label="Subject"
            value={subject}
            items={[
              { value: "", label: "All subjects" },
              { value: "maths", label: "Combined Mathematics" },
              ...subjects.map((s) => ({ value: s.id, label: s.title })),
            ]}
            onValue={setSubject}
          />
        </label>
        {paper !== PAPERS[0] && paper !== "legacy" && (
          <label>
            Term
            <InkSelect
              label="Term"
              value={term}
              items={[{ value: "", label: "All terms" }, ...options(TERMS)]}
              onValue={setTerm}
            />
          </label>
        )}
        <button
          type="button"
          className="secondary"
          onClick={() =>
            csv("study-assessments.csv", [
              [
                "Title",
                "Subject",
                "Category",
                "Term",
                "Date written",
                "Marks",
                "Maximum",
                "Percentage",
              ],
              ...rows.map((a) => [
                a.title,
                name(a),
                a.paper,
                a.term,
                a.date,
                a.score,
                a.maximum,
                percent(a.score, a.maximum),
              ]),
            ])
          }
        >
          <Download size={15} />
          CSV
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!rows.length && !legacyWritten.length && <p>No results for this selection.</p>}
      {legacyWritten.map(({ occurrence, series }) => (
        <article className="resultCard" key={occurrence.id}>
          <div><h3>{series.title}</h3><time>{occurrence.outcomeOn}</time></div>
          <b>Marks pending</b>
          <button
            type="button"
            className="secondary"
            onClick={() => edit("assessment", {
            occurrence: occurrence.id, subject: series.subject,
            date: occurrence.outcomeOn, subjectGroup: series.subjectGroup,
          })}>Open written paper</button>
        </article>
      ))}
      {rows.map((a) => (
        <article
          key={a.id}
          id={"assessment-" + a.id}
          style={
            {
              "--pencil": palette[subjectGroup(a.subject)],
            } as React.CSSProperties
          }
        >
          <div>
            <h3>
              {a.paper ?? a.title}
              {a.term && " · " + a.term}
            </h3>
            <span>{name(a)}</span> · <time>{a.date}</time>
            {!a.paper && " · Unclassified"}
            {a.source && " · " + a.source}
            {a.notes && (
              <details>
                <summary>Notes</summary>
                {a.notes}
              </details>
            )}
            {assessmentMistakeContext(a) && (
              <div className="actions">
                {itemsOf(items, "mistake")
                  .filter((mistake) => mistake.assessment === a.id)
                  .map((mistake) => (
                    <button
                      key={mistake.id}
                      type="button"
                      className="secondary"
                      onClick={() => {
                        const context = assessmentMistakeContext(a);
                        if (context) edit("mistake", context, mistake);
                      }}
                    >
                      Edit mistake · {mistake.question ?? mistake.title}
                    </button>
                  ))}
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    const context = assessmentMistakeContext(a);
                    if (context) edit("mistake", context);
                  }}
                >
                  Record mistake for this paper
                </button>
              </div>
            )}
            {a.correction && (
              <div className="actions">
                {a.correction.completedOn ? (
                  <>
                    <small>
                      Corrections finished ·{" "}
                      <time>{a.correction.completedOn}</time>
                    </small>
                    {a.subject && (
                      <Link className="secondary" to={"/planner?retest=" + a.id}>
                        Plan retest
                      </Link>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setCorrectionDraft(a)}
                  >
                    Correction pending
                    {a.correction.minutes
                      ? " · " + a.correction.minutes + " min"
                      : ""}
                  </button>
                )}
              </div>
            )}
          </div>
          <b>
            {a.score === undefined ? "Marks pending" : a.score + " / " + a.maximum}
          </b>
          <strong>{percent(a.score, a.maximum)}</strong>
          <div className="actions">
            <button
              type="button"
              className="icon-button"
              aria-label={"Edit " + a.title}
              onClick={() => edit("assessment", {}, a)}
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={"Delete " + a.title}
              disabled={busy}
              onClick={async () => {
                if (
                  !confirm(
                    "Delete " +
                      a.title +
                      "? Linked mistakes and retests will remain in your history.",
                  )
                )
                  return;
                setBusy(true);
                setError("");
                try {
                  await removeRecord(a);
                } catch (e) {
                  setError(String(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </article>
      ))}
      {rows.length > 0 && (
        <details onToggle={(e) => setTrends(e.currentTarget.open)}>
          <summary>Score trends</summary>
          {trends && <AssessmentChart assessments={rows} />}
        </details>
      )}
      {correctionDraft && (
        <CorrectionEditor
          assessment={correctionDraft}
          close={() => setCorrectionDraft(undefined)}
          captureMistake={(mistake) => {
            handledQueuedMistake.current = false;
            setQueuedMistake({ assessment: correctionDraft, mistake });
            setCorrectionDraft(undefined);
          }}
        />
      )}
    </section>
  );
}
