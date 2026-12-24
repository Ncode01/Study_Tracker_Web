import {
  defaultPreferences,
  type LessonIndex,
  type TopicIndex,
} from "./al";
import {
  commitmentRuleFor,
  itemsOf,
  type Item,
} from "./domain";
import { academicGraph } from "./academic-graph";
import { pendingAcademicWork } from "./academic-workload";
import { pendingMarks } from "./pending-marks";

const weekdayLabels = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export type LessonEvidenceCount = {
  total: number;
  attended: number;
  missed: number;
  unknown: number;
};

export type AcademicSetupSubject = {
  id: string;
  title: string;
  activeLeaves: number;
  mappedConcepts: number;
  scheduledReviews: number;
  tuitionSetting: "unconfigured" | "on" | "off";
  schoolLessons: LessonEvidenceCount;
  tuitionLessons: LessonEvidenceCount;
  syllabusPath: string;
  journeyPath: string;
};

export type AcademicSetupSeries = {
  id: string;
  title: string;
  activity: Item<"commitment">["activity"];
  subjectLabel: string;
  status: "Current from" | "Starts" | "Ended" | "No current rule";
  date?: string;
  weekday: string;
  time: string;
};

export type AcademicSetupReview = {
  subjects: AcademicSetupSubject[];
  routine?: { schoolWeekdays: string[] };
  series: AcademicSetupSeries[];
  pending: {
    papers: number;
    requiredRecordings: number;
    optionalRecordings: number;
    marks: number;
  };
  routes: {
    planner: string;
    assessments: string;
  };
};

function lessonEvidence(
  lessons: ReturnType<LessonIndex["forTopic"]>,
  source: Item<"lesson">["source"],
): LessonEvidenceCount {
  const selected = lessons.filter(
    (lesson) => lesson.track === "al-2028" && lesson.source === source,
  );
  return {
    total: selected.length,
    attended: selected.filter((lesson) => lesson.attendance === "attended").length,
    missed: selected.filter((lesson) => lesson.attendance === "missed").length,
    unknown: selected.filter((lesson) => lesson.attendance === "unknown").length,
  };
}

function seriesStatus(
  series: Item<"commitment">,
  today: string,
): Pick<AcademicSetupSeries, "status" | "date" | "weekday" | "time"> {
  const current = commitmentRuleFor(series, today);
  const future = series.rules
    .filter((rule) => rule.from > today)
    .sort((a, b) => a.from.localeCompare(b.from))[0];
  const historical = series.rules
    .filter((rule) => rule.from <= today)
    .sort((a, b) => a.from.localeCompare(b.from))
    .at(-1);
  const rule = current ?? future ?? historical;
  const status = current
    ? "Current from"
    : future
      ? "Starts"
      : historical?.until && historical.until < today
        ? "Ended"
        : "No current rule";
  const day = rule?.weekday
    ? weekdayLabels[rule.weekday - 1]
    : rule
      ? "Monday (default)"
      : "Day not set";
  const time = rule?.startMinute === undefined
    ? rule?.durationMinutes === undefined
      ? "Time not set"
      : `Time not set · ${rule.durationMinutes} min estimated`
    : `${String(Math.floor(rule.startMinute / 60)).padStart(2, "0")}:${String(rule.startMinute % 60).padStart(2, "0")}${rule.durationMinutes ? ` · ${rule.durationMinutes} min` : ""}`;
  return {
    status,
    date: current?.from ?? (future ? future.from : historical?.until),
    weekday: day,
    time,
  };
}

export function academicSetupRoutes(subjectId: string, today: string) {
  return {
    syllabus: `/syllabus/${subjectId}`,
    journey: `/syllabus/journey?route=${subjectId}`,
    planner: `/planner?view=week&date=${today}`,
    assessments: "/progress?tab=assessments",
  };
}

/** Builds a read-only setup snapshot from the current workspace projection. */
export function academicSetupReview(
  items: Item[],
  topics: TopicIndex,
  lessons: LessonIndex,
  today: string,
  prefs?: Item<"preferences">,
): AcademicSetupReview {
  const subjects = itemsOf(items, "subject")
    .filter((subject) => subject.track === "al-2028")
    .sort((a, b) => a.id.localeCompare(b.id));
  const rawPreferences = itemsOf(items, "preferences")[0];
  const preferences = prefs ?? rawPreferences ?? defaultPreferences(items);
  const graph = academicGraph(topics);

  const subjectReview = subjects.map((subject) => {
    const leaves = topics.leaves.filter(
      (topic) => topic.subject === subject.id && !topic.archived,
    );
    const mappedConcepts = new Set(
      leaves.flatMap((topic) => {
        const nodeId = graph.nodeByTopic.get(topic.id);
        const node = nodeId ? graph.nodes.get(nodeId) : undefined;
        return nodeId && node?.kind === "concept" &&
          !graph.ambiguous.has(nodeId) && graph.topicByNode.get(nodeId)?.id === topic.id
          ? [nodeId]
          : [];
      }),
    );
    const subjectLessons = lessons.bySubject.get(subject.id) ?? [];
    const tuition = rawPreferences?.tuitionEnabled[subject.id];
    const routes = academicSetupRoutes(subject.id, today);
    return {
      id: subject.id,
      title: subject.title,
      activeLeaves: leaves.length,
      mappedConcepts: mappedConcepts.size,
      scheduledReviews: leaves.filter((topic) => !!topic.schedule).length,
      tuitionSetting: tuition === undefined ? "unconfigured" as const : tuition ? "on" as const : "off" as const,
      schoolLessons: lessonEvidence(subjectLessons, "school"),
      tuitionLessons: lessonEvidence(subjectLessons, "tuition"),
      syllabusPath: routes.syllabus,
      journeyPath: routes.journey,
    };
  });

  const work = pendingAcademicWork(items, today, preferences);
  const papers = work.filter((entry) => entry.occurrence?.activity === "paper").length;
  const requiredRecordings = work.filter(
    (entry) => entry.occurrence?.activity === "required-recording",
  ).length;
  const optionalRecordings = work.filter(
    (entry) => entry.occurrence?.activity === "optional-recording",
  ).length;
  const subjectTitles = new Map(subjects.map((subject) => [subject.id, subject.title]));
  const series = itemsOf(items, "commitment")
    .filter((item) => item.track === "al-2028")
    .map((item) => ({
      id: item.id,
      title: item.title,
      activity: item.activity,
      subjectLabel: item.subjectGroup === "combined-maths"
        ? "Combined Mathematics"
        : item.subject
          ? subjectTitles.get(item.subject) ?? "Subject not found"
          : "Subject not set",
      ...seriesStatus(item, today),
    }))
    .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const routine = rawPreferences?.personalRoutine
    ? {
        schoolWeekdays: rawPreferences.personalRoutine.schoolWeekdays.map(
          (day) => weekdayLabels[day - 1],
        ),
      }
    : undefined;
  const firstSubject = subjects[0];
  const routes = academicSetupRoutes(firstSubject?.id ?? "", today);

  return {
    subjects: subjectReview,
    routine,
    series,
    pending: {
      papers,
      requiredRecordings,
      optionalRecordings,
      marks: pendingMarks(items, today).length,
    },
    routes: { planner: routes.planner, assessments: routes.assessments },
  };
}
