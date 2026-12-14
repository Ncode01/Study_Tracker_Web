import { useState } from "react";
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

const percent = (score: number, max: number) =>
  Number(((score / max) * 100).toFixed(2)) + "%";
type Assessment = Item<"assessment">;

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
  const legacy = !!record && !record.paper;
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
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
          setBusy(true);
          setError("");
          try {
            const data = new FormData(e.currentTarget);
            const number = (key: string) =>
              data.get(key) ? Number(data.get(key)) : undefined;
            const date = String(data.get("date"));
            const term = termTest ? String(data.get("term")) : undefined;
            const title = paper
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
              kind: "assessment",
              track: "al-2028",
              title,
              subject: subject || undefined,
              date,
              paper: paper || undefined,
              term,
              score: Number(score),
              maximum: Number(max),
              notes: data.get("notes") || undefined,
              minutes: number("minutes"),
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
          <label>
            Assessment category
            <select
              value={paper}
              onChange={(e) => {
                setPaper(e.target.value);
                if (!e.target.value || e.target.value === PAPERS[0])
                  setTerm("");
              }}
            >
              {legacy && <option value="">Unclassified</option>}
              {PAPERS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <select
              required={!!paper}
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setIds([]);
                setChanged(true);
              }}
            >
              <option value="">Choose subject</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="sf-fields">
          {termTest && (
            <label>
              Term
              <select
                name="term"
                required
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              >
                <option value="" disabled>
                  Choose term
                </option>
                {TERMS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Date written
            <input
              type="date"
              name="date"
              max={today}
              required
              defaultValue={record?.date ?? today}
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
              required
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
              required
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </label>
          <output>
            {score !== "" && Number(max) > 0
              ? percent(Number(score), Number(max))
              : "—"}
          </output>
        </div>
        <details>
          <summary>More options</summary>
          <div className="sf-stack">
            <div className="sf-fields">
              {(["correct", "incorrect", "unanswered", "minutes"] as const).map(
                (k) => (
                  <label key={k}>
                    {k[0].toUpperCase() + k.slice(1)}
                    <input
                      type="number"
                      name={k}
                      defaultValue={record?.[k]}
                      min={k === "minutes" ? 1 : 0}
                    />
                  </label>
                ),
              )}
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
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save assessment"}
          </button>
        </footer>
      </form>
    </StudyDialog>
  );
}

export function Results() {
  const { items, edit, removeRecord } = useWorkspace();
  const [subject, setSubject] = useState("");
  const [paper, setPaper] = useState("");
  const [term, setTerm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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
  return (
    <section className="results">
      <header>
        <h2>Assessment history</h2>
        <button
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
          <select
            value={paper}
            onChange={(e) => {
              setPaper(e.target.value);
              setTerm("");
            }}
          >
            <option value="">All categories</option>
            {PAPERS.map((p) => (
              <option key={p}>{p}</option>
            ))}
            <option value="legacy">Unclassified</option>
          </select>
        </label>
        <label>
          Subject
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">All subjects</option>
            <option value="maths">Combined Mathematics</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
        {paper !== PAPERS[0] && paper !== "legacy" && (
          <label>
            Term
            <select value={term} onChange={(e) => setTerm(e.target.value)}>
              <option value="">All terms</option>
              {TERMS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <button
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
      {!rows.length && <p>No results for this selection.</p>}
      {rows.map((a) => (
        <article
          key={a.id}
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
          </div>
          <b>
            {a.score} / {a.maximum}
          </b>
          <strong>{percent(a.score, a.maximum)}</strong>
          <div>
            <button
              aria-label={"Edit " + a.title}
              onClick={() => edit("assessment", {}, a)}
            >
              <Pencil size={16} />
            </button>
            <button
              aria-label={"Delete " + a.title}
              disabled={busy}
              onClick={async () => {
                if (!confirm("Delete " + a.title + "?")) return;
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
        <details>
          <summary>Score trends</summary>
          <AssessmentChart assessments={rows} />
        </details>
      )}
    </section>
  );
}
