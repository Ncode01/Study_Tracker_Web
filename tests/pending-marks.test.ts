import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { pendingMarks } from "../src/pending-marks";

const today = "2026-06-10";
const created = "2026-06-01T00:00:00.000Z";
const subject = defaultSubjects()[0].id;
const paperSeries = (
  id: string,
  overrides: Partial<Item<"commitment">> = {},
): Item<"commitment"> => ({
  id,
  kind: "commitment",
  created,
  track: "al-2028",
  title: "Weekly paper",
  subject,
  activity: "paper",
  rules: [{ from: today, durationMinutes: 60, fixed: false }],
  ...overrides,
});
const written = (
  id: string,
  series: string,
  overrides: Partial<Item<"occurrence">> = {},
): Item<"occurrence"> => ({
  id,
  kind: "occurrence",
  created,
  track: "al-2028",
  series,
  originalDate: today,
  outcome: "written",
  outcomeOn: today,
  ...overrides,
});
const assessment = (
  id: string,
  overrides: Partial<Item<"assessment">> = {},
): Item<"assessment"> => ({
  id,
  kind: "assessment",
  created,
  track: "al-2028",
  title: "Term paper",
  subject,
  date: today,
  correction: {},
  ...overrides,
});

describe("pending paper marks", () => {
  it("deduplicates linked written papers and uses stable legacy identities", () => {
    const series = paperSeries("weekly-series");
    const occurrence = written("weekly-occurrence", series.id);
    const linked = assessment("result-weekly-occurrence", { occurrence: occurrence.id });
    const result = pendingMarks(
      [...defaultSubjects(), series, occurrence, linked, written("legacy-paper", series.id)],
      today,
    );
    expect(result.map(({ id }) => id).sort()).toEqual([
      `marks:${linked.id}`,
      "marks:legacy-paper",
    ].sort());
    expect(result.find(({ id }) => id === "marks:legacy-paper")).toMatchObject({
      kind: "occurrence",
      subject,
      title: series.title,
    });
  });

  it("treats zero as scored and keeps correction-completed unmarked assessments pending", () => {
    const unmarked = assessment("unmarked", {
      correction: { completedOn: today, minutes: 35 },
    });
    const zero = assessment("zero-score", { score: 0, maximum: 100 });
    expect(pendingMarks([...defaultSubjects(), unmarked, zero], today)).toMatchObject([
      { id: "marks:unmarked", date: today, title: unmarked.title },
    ]);
  });

  it("does not create a legacy row when any linked assessment exists", () => {
    const series = paperSeries("linked-series");
    const occurrence = written("linked-occurrence", series.id);
    const marked = assessment("marked", { occurrence: occurrence.id, score: 0, maximum: 100 });
    expect(pendingMarks([...defaultSubjects(), series, occurrence, marked], today)).toEqual([]);
  });

  it("ignores future, cancelled, other-track, non-paper and non-written records", () => {
    const alPaper = paperSeries("al-paper");
    const otherTrackPaper = paperSeries("other-track-paper", { track: "ai-olympiads" });
    const tuition = paperSeries("not-paper", { activity: "tuition" });
    const records: Item[] = [
      ...defaultSubjects(),
      alPaper,
      otherTrackPaper,
      tuition,
      written("future", alPaper.id, { outcomeOn: "2026-06-11" }),
      written("cancelled", alPaper.id, { cancelled: true }),
      written("other-track", otherTrackPaper.id),
      written("tuition-result", tuition.id),
      written("not-written", alPaper.id, { outcome: "completed" }),
      assessment("future-assessment", { date: "2026-06-11" }),
      assessment("other-track-assessment", { track: "ai-olympiads" }),
    ];
    expect(pendingMarks(records, today)).toEqual([]);
  });

  it("preserves the Combined Mathematics group for legacy paper actions", () => {
    const series = paperSeries("combined-paper", {
      subject: undefined,
      subjectGroup: "combined-maths",
    });
    const occurrence = written("combined-written", series.id);
    expect(pendingMarks([...defaultSubjects(), series, occurrence], today)).toMatchObject([
      {
        id: "marks:combined-written",
        subject: undefined,
        subjectGroup: "combined-maths",
        date: today,
      },
    ]);
  });

  it("derives a linked assessment display group only from a valid Combined Mathematics paper series", () => {
    const series = paperSeries("combined-assessment-series", {
      subject: undefined,
      subjectGroup: "combined-maths",
    });
    const occurrence = written("combined-assessment-occurrence", series.id);
    const linked = assessment("combined-assessment", {
      occurrence: occurrence.id,
      subject: undefined,
    });
    expect(pendingMarks([...defaultSubjects(), series, occurrence, linked], today)).toMatchObject([
      {
        kind: "assessment",
        id: "marks:combined-assessment",
        subject: undefined,
        subjectGroup: "combined-maths",
      },
    ]);

    const unknown = assessment("unknown-group", { subject: undefined });
    expect(pendingMarks([...defaultSubjects(), unknown], today)[0].subjectGroup).toBeUndefined();
  });
});
