import { z } from "zod";
import { defaultPreferences, isAlItem } from "./al";
import { prepareImport } from "./backup";
import { dayKey, shiftDay } from "./calculations";
import {
  commitmentRuleSchema,
  itemSchema,
  itemsOf,
  models,
  personalRoutineSchema,
  type Item,
} from "./domain";
import { equal } from "./equal";
import { agendaForRange, overlaps } from "./planning";

const packageKind = "studyforge-academic-population";
const packageSchema = z.strictObject({
  kind: z.literal(packageKind),
  version: z.literal(1),
  owner: z.string().min(1),
  created: z.iso.datetime(),
  timezone: z.literal("Asia/Colombo"),
  routine: personalRoutineSchema.optional(),
  commitments: z.array(models.commitment.omit({
    created: true, track: true, subject: true,
  }).extend({
    subjectTitle: z.string().trim().min(1).optional(),
    rules: z.array(commitmentRuleSchema).min(1).max(100),
  }).strict()).max(50),
  context: z.array(z.strictObject({
    reportedOn: z.iso.date(),
    summary: z.string().trim().min(1).max(500),
    subjectTitle: z.string().trim().min(1),
    topicTitles: z.array(z.string().trim().min(1)).max(10),
  })).max(20).optional(),
});

export function isPopulationPackage(input: unknown) {
  return !!input && typeof input === "object" && "kind" in input &&
    input.kind === packageKind;
}

const normalized = (name: string) =>
  name.trim().toLowerCase().replace(/\s+/g, " ");

export function preparePopulation(input: unknown, records: Item[], owner: string) {
  const parsed = packageSchema.safeParse(input);
  if (!parsed.success)
    throw Error("Invalid schedule package. " + parsed.error.issues[0].path.join(".") + " " + parsed.error.issues[0].message);
  const data = parsed.data;
  if (data.owner !== owner)
    throw Error("This schedule package belongs to another workspace.");
  const subjects = itemsOf(records, "subject").filter((item) => item.track === "al-2028");
  const resolveSubject = (title: string) => {
    const matches = subjects.filter((item) => normalized(item.title) === normalized(title));
    if (matches.length !== 1 || !isAlItem(matches[0]))
      throw Error("Resolve the existing A/L subject for " + title + " before applying this package.");
    return matches[0];
  };
  const existing = itemsOf(records, "commitment");
  const ids = new Set<string>();
  const candidates: Item<"commitment">[] = [];
  const commitments: Item<"commitment">[] = [];
  let duplicates = 0;
  for (const { subjectTitle, ...entry } of data.commitments) {
    if (ids.has(entry.id)) throw Error("Duplicate schedule package ID " + entry.id + ".");
    ids.add(entry.id);
    if (entry.subjectGroup) {
      resolveSubject("Pure Mathematics");
      resolveSubject("Applied Mathematics");
    }
    const item = itemSchema.parse({
      ...entry, subject: subjectTitle ? resolveSubject(subjectTitle).id : undefined,
      kind: "commitment", track: "al-2028", created: data.created,
    }) as Item<"commitment">;
    const sameId = records.find((record) => record.id === item.id);
    const sameName = (other: Item<"commitment">) =>
      other.activity === item.activity && other.subject === item.subject &&
      other.subjectGroup === item.subjectGroup && normalized(other.title) === normalized(item.title);
    const matching = sameId ?? existing.find(sameName) ?? candidates.find(sameName);
    if (matching) {
      if (matching.kind !== "commitment" || !sameName(matching) ||
        (matching.id !== item.id && !equal(matching.rules, item.rules)))
        throw Error("An existing commitment conflicts with " + item.title + ".");
      duplicates++;
      commitments.push(matching);
    } else {
      candidates.push(item);
      commitments.push(item);
    }
  }
  const plan = prepareImport({ version: 3, records: candidates }, records, "merge");
  const preferences = itemsOf(records, "preferences")[0];
  if (data.routine && preferences?.personalRoutine) {
    const { nonSchoolStudyStartMinute, nonSchoolStudyEndMinute, ...existingSchool } = preferences.personalRoutine;
    const desired = {
      ...data.routine,
      nonSchoolStudyStartMinute: data.routine.nonSchoolStudyStartMinute ?? nonSchoolStudyStartMinute,
      nonSchoolStudyEndMinute: data.routine.nonSchoolStudyEndMinute ?? nonSchoolStudyEndMinute,
    };
    if (!equal(
      { ...existingSchool, nonSchoolStudyStartMinute, nonSchoolStudyEndMinute },
      desired,
    )) throw Error("The package conflicts with your saved personal routine. Review it in Settings first.");
  }
  const routineChange = data.routine && !preferences?.personalRoutine
    ? { ...(preferences ?? { ...defaultPreferences(records), created: data.created }), personalRoutine: data.routine }
    : undefined;
  const context = (data.context ?? []).map(({ subjectTitle, topicTitles, ...entry }) => {
    const subject = resolveSubject(subjectTitle);
    const topics = itemsOf(records, "topic").filter((item) =>
      !item.archived && item.subject === subject.id &&
      topicTitles.some((title) => normalized(title) === normalized(item.title)));
    return { ...entry, subject, topics };
  });
  const changes = [...plan.fresh, ...(routineChange ? [routineChange] : [])];
  const changedIds = new Set(changes.map((item) => item.id));
  const workspace = [...records.filter((item) => !changedIds.has(item.id)), ...changes];
  const today = dayKey();
  const warnings = new Set<string>();
  for (const [date, rows] of agendaForRange(workspace, today, shiftDay(today, 6), today)) {
    for (const { item, slot } of rows) {
      if (item.kind !== "scheduled" || !item.occurrence ||
        !changedIds.has(item.occurrence.series.id)) continue;
      if (item.note) warnings.add(`${date} · ${item.title} · ${item.note}`);
      if (!slot) continue;
      for (const other of rows)
        if (other.item.id !== item.id && other.slot && overlaps(slot, other.slot))
          warnings.add(`${date} · ${item.title} overlaps ${other.item.title}.`);
    }
  }
  return {
    commitments,
    duplicates,
    routineChange,
    preferences,
    context,
    warnings: [...warnings],
    changes,
  };
}
