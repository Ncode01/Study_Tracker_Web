import {
  curriculumVersion,
  journeyCatalog,
  journeySubjects,
  type JourneyNode,
} from "./journey-catalog";

export const weightVersion = "nie-2017-periods-2";

const physicsUnits = [30, 110, 100, 60, 20, 60, 40, 70, 40, 40, 30];
const chemistryUnits = [35, 35, 37, 32, 41, 64, 17, 46, 46, 14, 41, 94, 33, 65];

const physicsLessons = [
  [2, 4, 4, 12, 8],
  [18, 12, 20, 12, 15, 13, 10, 10],
  [15, 8, 15, 12, 10, 5, 5, 5, 15],
];
// Reconciled against official NIE Grade 12 Chemistry competency-level periods:
// Unit 1: 6+3+8+6+12 = 35 | Unit 2: 14+11+10 = 35 | Unit 3: 9+10+18 = 37
const chemistryLessons = [
  [6, 3, 8, 6, 12],
  [14, 11, 10],
  [9, 10, 18],
];
// Units 4–6 official NIE allocations mapped onto existing catalog sub-lessons:
// Unit 4 (32): 4.1=1, 4.2=10, 4.3=7, 4.4=6, 4.5=8
// Unit 5 (41): 5.1=4, 5.2=22, 5.3=10, 5.4=5
// Unit 6 (64): 6.1=10 (s-elem), 6.2=24 (p-block), 6.3=8 (s-comp), 6.4=8, 6.5=6, 6.6=8
const chemistryPools: Record<string, { group: string; periods: number }> = {
  "chemistry/4.1": { group: "chemistry/4.1", periods: 1 },
  "chemistry/4.2": { group: "chemistry/4.2", periods: 10 },
  "chemistry/4.3": { group: "chemistry/4.3", periods: 7 },
  "chemistry/4.4": { group: "chemistry/4.4", periods: 6 },
  "chemistry/4.5": { group: "chemistry/4.5", periods: 8 },
  "chemistry/5.1": { group: "chemistry/5.1", periods: 4 },
  "chemistry/5.2": { group: "chemistry/5.2", periods: 22 },
  "chemistry/5.3": { group: "chemistry/5.3", periods: 10 },
  "chemistry/5.4": { group: "chemistry/5.4", periods: 5 },
  "chemistry/6.1": { group: "chemistry/6.1", periods: 10 },
  "chemistry/6.2": { group: "chemistry/6.2", periods: 24 },
  "chemistry/6.3": { group: "chemistry/6.3", periods: 8 },
  "chemistry/6.4": { group: "chemistry/6.4", periods: 8 },
  "chemistry/6.5": { group: "chemistry/6.5", periods: 6 },
  "chemistry/6.6": { group: "chemistry/6.6", periods: 8 },
};
const mathsPeriods: Record<string, number> = {
  "pure/1.1–1.2": 2,
  "pure/2.1–2.2": 4,
  "pure/8.1–8.2": 2,
  "pure/17.1–17.2": 3,
  "pure/9.1–9.4": 12,
  "pure/11.1": 1,
  "pure/11.2": 6,
  "pure/4.1–4.3": 7,
  "pure/10.1–10.4": 14,
  "pure/5.1": 6,
  "pure/6.1": 1,
  "pure/7.1–7.3": 14,
  "pure/9.5": 4,
  "pure/3.1–3.2": 25,
  "pure/12.1–12.3": 8,
  "pure/13.1–13.8": 18,
  "pure/14.1–14.8": 30,
  "pure/15.1–15.4": 15,
  "pure/18.1–18.5": 16,
  "pure/16.1–16.9": 28,
  "pure/26.1,27.1–27.5": 15,
  "pure/24.1–24.5": 15,
  "pure/19.1": 5,
  "pure/20.1–21.2": 18,
  "pure/22.1–22.3": 12,
  "pure/23": 18,
  "pure/25.1–25.4": 14,
  "applied/1.1–1.4": 14,
  "applied/2.1–2.3": 11,
  "applied/2.4–2.7": 23,
  "applied/3.1–3.3": 23,
  "applied/3.7": 10,
  "applied/2.8": 8,
  "applied/2.9": 10,
  "applied/3.4–3.6": 22,
  "applied/3.8": 17,
  "applied/2.10": 10,
  "applied/2.11": 10,
  "applied/3.11–3.13": 16,
  "applied/3.9–3.10": 10,
  "applied/3.14–3.16": 20,
  "applied/4.1–4.2": 10,
  "applied/3.17–3.19": 18,
  "applied/2.12–2.17": 20,
  "applied/4.3–4.5": 18,
  "applied/5.1–5.9": 18,
};

const nodes = new Map(journeyCatalog.map((node) => [node.id, node]));
const subjects = new Map(
  journeySubjects.map((subject) => [subject.id, subject]),
);
const concepts = journeyCatalog.filter((node) => node.kind === "concept");

function allocation(node: JourneyNode): {
  group: string;
  lesson: string;
  periods: number | null;
  officialPeriods: number | null;
  level: string;
  method: string;
  source: string;
} {
  const subject = subjects.get(node.subject)!;
  const lesson = nodes.get(nodes.get(node.parent)!.parent)!;
  const unit = nodes.get(lesson.parent)!;
  const [unitNumber, competency] = (lesson.reference ?? "")
    .split(".")
    .map(Number);
  if (subject.code === "physics" || subject.code === "chemistry") {
    const isPhysics = subject.code === "physics";
    if (!isPhysics && chemistryPools[lesson.id]) {
      const pool = chemistryPools[lesson.id];
      return {
        group: pool.group,
        lesson: lesson.id,
        periods: pool.periods,
        officialPeriods: pool.periods,
        level: "competency",
        method:
          "official competency level mapped across catalog sub-lessons; provisional equal concept shares",
        source: subject.source,
      };
    }
    const unitAllocation = (isPhysics ? physicsUnits : chemistryUnits)[
      Number(unit.reference) - 1
    ];
    const lessonAllocations = (isPhysics ? physicsLessons : chemistryLessons)[
      Number(unit.reference) - 1
    ];
    const official = lessonAllocations?.[competency - 1];
    if (official && lesson.parent === `${subject.code}/unit-${unitNumber}`) {
      const residual = isPhysics && lesson.id === "physics/2.7";
      return {
        group: lesson.id,
        lesson: lesson.id,
        periods: official,
        officialPeriods: residual ? null : official,
        level: residual ? "unit residual" : "competency",
        method: residual
          ? "derived residual; provisional equal concept shares"
          : "official competency; provisional equal concept shares",
        source: subject.source,
      };
    }
    // Keep later science denominators at the cited unit allocation until the
    // detailed competency tables have been reconciled with the editorial catalog.
    return {
      group: unit.id,
      lesson: lesson.id,
      periods:
        unitAllocation === undefined
          ? null
          : unitAllocation -
              (lessonAllocations?.reduce((sum, value) => sum + value, 0) ??
                0) || null,
      officialPeriods: lessonAllocations ? null : (unitAllocation ?? null),
      level: lessonAllocations ? "unit residual" : "unit",
      method: lessonAllocations
        ? "derived residual; provisional equal concept shares"
        : "official unit; provisional equal concept shares",
      source: subject.source,
    };
  }
  const group =
    lesson.id === "pure/11.1–11.2"
      ? `pure/${node.reference}`
      : lesson.id.startsWith("pure/23.")
        ? "pure/23"
        : lesson.id;
  return {
    group,
    lesson: lesson.id,
    periods: mathsPeriods[group] ?? null,
    officialPeriods: mathsPeriods[group] ?? null,
    level: "competency group",
    method: "NIE term table; provisional equal concept shares",
    source: subject.source + "#page=15",
  };
}

const allocations = concepts.map((node) => ({ node, ...allocation(node) }));
const counts = new Map<string, number>();
for (const row of allocations)
  counts.set(row.group, (counts.get(row.group) ?? 0) + 1);

export const curriculumWeights = allocations.map((row) => ({
  ...row,
  key: `${curriculumVersion}/${row.node.id}`,
  allocatedPeriods: row.periods,
  periods: row.periods === null ? null : row.periods / counts.get(row.group)!,
  provenance: row.periods === null ? "unknown" : "estimated",
  curriculumVersion,
  weightVersion,
}));
export type WeightedConcept = (typeof curriculumWeights)[number];

export const weightedByNode = new Map(
  curriculumWeights.map((row) => [row.node.id, row]),
);
export const weightedByKey = new Map(
  curriculumWeights.map((row) => [row.key, row]),
);

export const curriculumScopes = [
  ["t1t2", "Grade 12 · Terms 1 and 2"],
  ["t1", "Grade 12 · Term 1"],
  ["t2", "Grade 12 · Term 2"],
  ["g12", "Grade 12"],
  ["g13", "Grade 13"],
  ["al", "Entire A/L catalog"],
] as const;

export function subjectMatches(subject: string, filter: string) {
  return (
    filter === "all" ||
    subject === filter ||
    (filter === "maths" &&
      ["pure", "applied"].includes(subjects.get(subject)?.code ?? ""))
  );
}

export function selectCurriculum(
  subject: string,
  scope: string,
  unit?: string,
) {
  return curriculumWeights.filter((row) => {
    const { node, lesson } = row;
    if (
      !subjectMatches(node.subject, subject) ||
      (unit && nodes.get(lesson)?.parent !== unit && lesson !== unit)
    )
      return false;
    switch (scope) {
      case "t1":
        return node.readinessScope === "term-1";
      case "t2":
        return node.readinessScope === "term-2";
      case "g12":
        return node.term?.startsWith("Grade 12");
      case "g13":
        return node.term?.startsWith("Grade 13");
      case "al":
        return true;
      default:
        return Boolean(node.readinessScope);
    }
  });
}
