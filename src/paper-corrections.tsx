import { useRef, useState } from "react";
import { itemSchema, makeBase, itemsOf, type Item } from "./domain";
import { useWorkspace } from "./workspace";
import { StudyDialog, useToday } from "./study-ui";
import {
  markCorrectionsReviewed,
  paperState,
  stablePaperId,
} from "./paper-workflow";

const categories = [
  "Conceptual",
  "Calculation",
  "Careless",
  "Wrong method",
  "Time management",
  "Incomplete solution",
  "Forgotten theory",
  "Programming logic",
  "Syntax",
  "Other",
] as const;

export function PaperCorrections({
  paper,
  close,
}: {
  paper: Item<"paperPractice">;
  close: () => void;
}) {
  const { items, commitAcademicChanges } = useWorkspace();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const lifecycle = paperState(items, paper);
  const assessment = lifecycle.assessment;
  const today = useToday();

  async function runCorrectionSave(action: () => Promise<void>) {
    if (saveLock.current) return;

    saveLock.current = true;
    setSaving(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : String(failure),
      );
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  if (!assessment)
    return (
      <StudyDialog title="Corrections" close={close}>
        <p>Mark this attempt before recording corrections.</p>
      </StudyDialog>
    );

  const mistakes = lifecycle.mistakes;
  return (
    <StudyDialog
      title="Paper corrections"
      close={() => {
        if (!saveLock.current) close();
      }}
      busy={saving}
    >
      <div className="sf-stack">
        {mistakes.map((mistake) => {
          const retests = lifecycle.retests.filter(
            (retest) => retest.mistake === mistake.id,
          );
          return (
            <article key={mistake.id}>
              <h3>
                {mistake.question ?? mistake.title} · {mistake.category}
              </h3>
              <p>{mistake.description}</p>
              {mistake.cause && <p>Cause: {mistake.cause}</p>}
              {mistake.approach && <p>Approach: {mistake.approach}</p>}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  void runCorrectionSave(async () => {
                    const data = new FormData(form);
                    const outcome = String(
                      data.get("outcome"),
                    ) as Item<"retest">["outcome"];
                    const date = String(data.get("date"));
                    const previous = retests.find(
                      (retest) => retest.date === date,
                    );
                    const base =
                      previous ?? {
                        ...makeBase(),
                        id: stablePaperId(
                          paper.id,
                          "retest",
                          `${mistake.id}-${date}`,
                        ),
                      };
                    const retest = itemSchema.parse({
                      ...base,
                      kind: "retest",
                      track: paper.track,
                      subject: paper.subject,
                      mistake: mistake.id,
                      date,
                      outcome,
                      notes: String(data.get("notes") || "") || undefined,
                    });
                    await commitAcademicChanges(
                      [retest],
                      previous ? [previous] : [],
                    );
                  });
                }}
              >
                <label>
                  Retest outcome
                  <select name="outcome">
                    <option>Needs practice</option>
                    <option>Solved independently</option>
                  </select>
                </label>
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    required
                    defaultValue={today}
                  />
                </label>
                <label>
                  Notes
                  <input name="notes" />
                </label>
                <button disabled={saving}>
                  {saving ? "Saving…" : "Record retest"}
                </button>
                <div role="group" aria-label="Recorded retest history">
                  {retests.map((retest) => (
                    <small key={retest.id}>
                      {retest.date}: {retest.outcome}
                    </small>
                  ))}
                </div>
              </form>
            </article>
          );
        })}
        <h3>Record significant mistake</h3>
        <form
          className="sf-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            void runCorrectionSave(async () => {
              const data = new FormData(form);
              const reference = String(data.get("question") || "");
              const id = stablePaperId(
                paper.id,
                "mistake",
                reference || makeBase().id,
              );
              const existing = items.find(
                (item): item is Item<"mistake"> =>
                  item.kind === "mistake" && item.id === id,
              );
              const base = existing ?? { ...makeBase(), id };
              const parsed = itemSchema.safeParse({
                ...base,
                kind: "mistake",
                track: paper.track,
                subject: paper.subject,
                title: reference || "Paper correction",
                question: reference || undefined,
                assessment: assessment.id,
                category: String(data.get("category")),
                description: String(data.get("description") || "") || undefined,
                cause: String(data.get("cause") || "") || undefined,
                approach: String(data.get("approach") || "") || undefined,
                topic: String(data.get("topic") || "") || undefined,
                date: today,
              });
              if (!parsed.success)
                throw new Error(
                  parsed.error.issues.map((issue) => issue.message).join(" "),
                );
              await commitAcademicChanges(
                [parsed.data],
                existing ? [existing] : [],
              );
            });
          }}
        >
          <label>
            Question reference
            <input name="question" maxLength={200} />
          </label>
          <label>
            Error category
            <select name="category">
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label>
            Topic
            <select name="topic">
              <option value="">Unknown</option>
              {itemsOf(items, "topic")
                .filter((topic) => topic.subject === paper.subject)
                .map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Error description
            <textarea name="description" />
          </label>
          <label>
            Cause
            <textarea name="cause" />
          </label>
          <label>
            Correct approach
            <textarea name="approach" />
          </label>
          <footer>
            <button className="primary" disabled={saving}>
              {saving ? "Saving…" : "Save mistake"}
            </button>
          </footer>
        </form>
        {!paper.correctionsReviewedAt && (
          <footer>
            <button
              className="primary"
              disabled={saving}
              onClick={() =>
                void runCorrectionSave(async () => {
                  await markCorrectionsReviewed(paper, commitAcademicChanges);
                  close();
                })
              }
            >
              {saving ? "Saving…" : "Complete correction review"}
            </button>
          </footer>
        )}
        {saving && <p role="status">Saving correction…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </StudyDialog>
  );
}
