import { describe, expect, it } from "vitest";
import { defaultPreferences } from "../src/al";
import { LessonIndex, TopicIndex } from "../src/al";
import { academicSetupReview, academicSetupRoutes } from "../src/academic-setup-review";
import {
  academicRelationshipIssues,
  defaultSubjects,
  itemSchema,
  weekdayOf,
  type Item,
} from "../src/domain";
import { journeyCatalog } from "../src/journey-catalog";
import { topicDraft } from "../src/journey-evidence";
import { shiftDay } from "../src/calculations";

const subjects = defaultSubjects();
const chemistry = subjects.find((item) => item.title === "Chemistry")!;
const physics = subjects.find((item) => item.title === "Physics")!;
const today = "2026-06-15";
const created = today + "T00:00:00.000Z";
const catalog = new Map(journeyCatalog.map((node) => [node.id, node]));
const topic = (id: string) => topicDraft(catalog.get(id)!, created);

const lesson = (
  id: string,
  subject: string,
  source: Item<"lesson">["source"],
  attendance: Item<"lesson">["attendance"],
  topicId: string,
): Item<"lesson"> => ({
  id,
  kind: "lesson",
  track: "al-2028",
  created,
  subject,
  source,
  date: today,
  topicIds: [topicId],
  attendance,
  caughtUpTopicIds: [],
});

const series = (
  id: string,
  activity: Item<"commitment">["activity"],
  from: string,
  until?: string,
  changes: Partial<Item<"commitment">> = {},
): Item<"commitment"> => ({
  id,
  kind: "commitment",
  track: "al-2028",
  created,
  title: id,
  activity,
  rules: [{ from, until, weekday: weekdayOf(from), fixed: true }],
  ...changes,
});

describe("academic setup review snapshot", () => {
  it("keeps absent evidence, unconfigured tuition, explicit off, and an empty saved routine distinct", () => {
    const noPreferenceReview = academicSetupReview(
      subjects,
      new TopicIndex([]),
      new LessonIndex([]),
      today,
    );
    const chemistryRow = noPreferenceReview.subjects.find((item) => item.id === chemistry.id)!;
    expect(chemistryRow).toMatchObject({
      activeLeaves: 0,
      mappedConcepts: 0,
      scheduledReviews: 0,
      tuitionSetting: "unconfigured",
      schoolLessons: { total: 0 },
      tuitionLessons: { total: 0 },
    });
    expect(noPreferenceReview.routine).toBeUndefined();

    const preferences: Item<"preferences"> = {
      ...defaultPreferences(subjects),
      created,
      tuitionEnabled: { [chemistry.id]: false },
      personalRoutine: {
        schoolWeekdays: [],
        wakeMinute: 300,
        leaveMinute: 360,
        returnMinute: 900,
        schoolStudyStartMinute: 960,
        schoolStudyEndMinute: 1320,
        bedtimeMinute: 1320,
      },
    };
    const savedReview = academicSetupReview(
      [...subjects, preferences],
      new TopicIndex([]),
      new LessonIndex([]),
      today,
    );
    expect(savedReview.subjects.find((item) => item.id === chemistry.id)?.tuitionSetting).toBe("off");
    expect(savedReview.routine).toEqual({ schoolWeekdays: [] });
  });

  it("counts only active unambiguous catalog-concept leaves and keeps recorded evidence source-specific", () => {
    const unit = { ...topic("chemistry/unit-4"), id: "legacy-unit", curriculumKey: undefined };
    const first = {
      ...topic("chemistry/4.2/ideal-gas-equation"),
      id: "first-gas",
      parent: unit.id,
      curriculumKey: undefined,
    };
    const second = {
      ...topic("chemistry/4.2/ideal-gas-equation"),
      id: "second-gas",
      title: "Ideal gas law",
      parent: unit.id,
      curriculumKey: undefined,
    };
    const mapped = topic("chemistry/3.2/mole-and-avogadro-constant");
    const physicsTopic = topic("physics/1.2/significant-figures");
    const archived = { ...topic("chemistry/4.2/gas-density-and-molar-mass"), archived: true };
    const topicIndex = new TopicIndex([unit, first, second, mapped, physicsTopic, archived]);
    const lessonRecords = [
      lesson("school-unknown", chemistry.id, "school", "unknown", mapped.id),
      lesson("tuition-missed", chemistry.id, "tuition", "missed", mapped.id),
      lesson("physics-school", physics.id, "school", "attended", physicsTopic.id),
    ];
    const lessons = new LessonIndex(lessonRecords);
    const records = [...subjects, unit, first, second, mapped, physicsTopic, archived, ...lessonRecords];
    expect(records.every((record) => itemSchema.safeParse(record).success)).toBe(true);
    expect(academicRelationshipIssues(records)).toEqual(new Map());
    const result = academicSetupReview(
      records,
      topicIndex,
      lessons,
      today,
    );
    const row = result.subjects.find((item) => item.id === chemistry.id)!;
    expect(row.activeLeaves).toBe(3);
    expect(row.mappedConcepts).toBe(1);
    expect(row.schoolLessons).toEqual({ total: 1, attended: 0, missed: 0, unknown: 1 });
    expect(row.tuitionLessons).toEqual({ total: 1, attended: 0, missed: 1, unknown: 0 });
  });

  it("reports current, future and ended rules, unknown times, and Combined Mathematics once", () => {
    const current = series("current-tuition", "tuition", shiftDay(today, -7), shiftDay(today, 2), {
      subject: physics.id,
      rules: [{ from: shiftDay(today, -7), until: shiftDay(today, 2), weekday: weekdayOf(shiftDay(today, -7)), fixed: true, durationMinutes: 75 }],
    });
    const futureCombined = series("future-combined-paper", "paper", shiftDay(today, 7), undefined, {
      subjectGroup: "combined-maths",
      rules: [{ from: shiftDay(today, 7), weekday: weekdayOf(shiftDay(today, 7)), fixed: true, startMinute: 900, durationMinutes: 120 }],
    });
    const ended = series("ended-recording", "required-recording", shiftDay(today, -14), shiftDay(today, -1), {
      subject: chemistry.id,
    });
    const records = [...subjects, current, futureCombined, ended];
    expect(records.every((record) => itemSchema.safeParse(record).success)).toBe(true);
    expect(academicRelationshipIssues(records)).toEqual(new Map());
    const review = academicSetupReview(
      records,
      new TopicIndex([]),
      new LessonIndex([]),
      today,
    );
    expect(review.series).toMatchObject([
      { id: "current-tuition", status: "Current from", date: shiftDay(today, -7), weekday: weekdayLabels(shiftDay(today, -7)), time: "Time not set · 75 min estimated" },
      { id: "ended-recording", status: "Ended", date: shiftDay(today, -1) },
      { id: "future-combined-paper", status: "Starts", date: shiftDay(today, 7), subjectLabel: "Combined Mathematics", time: "15:00 · 120 min" },
    ]);
    expect(review.series.filter((item) => item.subjectLabel === "Combined Mathematics")).toHaveLength(1);
  });

  it("keeps projected paper and recording obligations separate from pending marks without changing records", () => {
    const paper = series("paper-series", "paper", today, today);
    const recording = series("recording-series", "required-recording", today, today, {
      subject: chemistry.id,
    });
    const unmarked: Item<"assessment"> = {
      id: "unmarked-paper",
      kind: "assessment",
      track: "al-2028",
      created,
      subject: chemistry.id,
      title: "Unmarked paper",
      date: today,
    };
    const records: Item[] = [...subjects, paper, recording, unmarked];
    const before = structuredClone(records);
    const result = academicSetupReview(records, new TopicIndex([]), new LessonIndex([]), today);
    expect(result.pending).toEqual({
      papers: 1,
      requiredRecordings: 1,
      optionalRecordings: 0,
      marks: 1,
    });
    expect(records).toEqual(before);
  });

  it("uses the existing subject, Planner, and assessment routes", () => {
    expect(academicSetupRoutes(chemistry.id, today)).toEqual({
      syllabus: `/syllabus/${chemistry.id}`,
      journey: `/syllabus/journey?route=${chemistry.id}`,
      planner: `/planner?view=week&date=${today}`,
      assessments: "/progress?tab=assessments",
    });
  });
});

function weekdayLabels(date: string) {
  return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][
    weekdayOf(date) - 1
  ];
}
