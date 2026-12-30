import {
  academicRelationshipIssues,
  assessmentLinkProblem,
  backupSchema,
  defaultSubjects,
  hierarchyProblems,
  itemsOf,
  reviewProblems,
  topicReferences,
  topicRelationshipIssues,
  type Item,
  type Kind,
} from "./domain";
import { equal } from "./equal";

export const backupByteLimit = 30_000_000;
const groupLimit = 400;
export type ImportMode = "restore" | "merge";
export type BackupIssue = { id: string; problem: string };

function parseBackup(input: unknown) {
  if (typeof input !== "object" || input === null || !("version" in input))
    throw Error("Choose a StudyForge backup with a version and records.");
  if (input.version !== 1 && input.version !== 2 && input.version !== 3)
    throw Error("This backup version is unsupported.");
  if (!("records" in input) || !Array.isArray(input.records))
    throw Error("The backup must contain an array of records.");
  const result = backupSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const index = issue.path[1];
    throw Error(
      typeof index === "number"
        ? `Invalid backup record ${index + 1}. ${issue.message}`
        : `Invalid backup records. ${issue.message}`,
    );
  }
  return result.data;
}

export async function readBackup(file: Blob): Promise<unknown> {
  if (file.size > backupByteLimit) throw Error("Backup exceeds 30 MB.");
  const contents = await file.text();
  try {
    return JSON.parse(contents);
  } catch {
    throw Error("The backup is not valid JSON.");
  }
}

export function defaultImportMode(existing: Item[]): ImportMode {
  const seeds = new Map(defaultSubjects().map((item) => [item.id, item]));
  return existing.every((item) => equal(item, seeds.get(item.id)))
    ? "restore"
    : "merge";
}

// Required active links. Historical provenance (for example a session's
// former task) can outlive its target and retains the original ID.
export function backupDependencies(item: Item): [string, Kind][] {
  const links: [string, Kind][] = topicReferences(item).map((id) => [
    id,
    "topic",
  ]);
  if (item.kind !== "subject" && "subject" in item && item.subject)
    links.push([item.subject, "subject"]);
  switch (item.kind) {
    case "topic":
      if (item.parent) links.push([item.parent, "topic"]);
      for (const id of item.prerequisiteIds ?? []) links.push([id, "topic"]);
      if (item.schedule) links.push([item.schedule.lastEventId, "topicReview"]);
      break;
    case "occurrence":
      links.push([item.series, "commitment"]);
      break;
    case "assessment":
    case "lesson":
      if (item.occurrence) links.push([item.occurrence, "occurrence"]);
      break;
    case "task":
      if (item.work) links.push([item.work.id, item.work.kind === "recovery" ? "lesson" : "occurrence"]);
      if (item.assessment) links.push([item.assessment, "assessment"]);
      if (item.retestOf) links.push([item.retestOf, "assessment"]);
      break;
    case "topicReview":
      if (item.sessionId) links.push([item.sessionId, "session"]);
      break;
    case "learningEvidence":
      if (item.sessionId) links.push([item.sessionId, "session"]);
      break;
    case "academicTarget":
      if (item.previous) links.push([item.previous, "academicTarget"]);
      break;
    case "session":
      if (item.paperStudy) links.push([item.paperStudy.assessment, "assessment"]);
      if (item.work) links.push([item.work.id, item.work.kind === "recovery" ? "lesson" : "occurrence"]);
      if (item.reviewId) links.push([item.reviewId, "topicReview"]);
      break;
    case "plannerDay":
      if (item.prioritySubject) links.push([item.prioritySubject, "subject"]);
      break;
    case "preferences":
      for (const id of Object.keys(item.tuitionEnabled))
        links.push([id, "subject"]);
      break;
    case "attempt":
      links.push([item.problem, "problem"]);
      break;
    case "card":
      links.push([item.deck, "deck"]);
      break;
    case "review":
      links.push([item.card, "card"]);
      break;
    case "retest":
      links.push([item.mistake, "mistake"]);
      break;
  }
  return links;
}

function findOverlaps(records: Item[], incoming: ReadonlySet<string>) {
  const warnings: BackupIssue[] = [];
  const sessions = itemsOf(records, "session").sort(
    (a, b) => Date.parse(a.started) - Date.parse(b.started),
  );
  let latest: Item<"session"> | undefined;
  let latestIncoming: Item<"session"> | undefined;
  for (const session of sessions) {
    const fresh = incoming.has(session.id);
    const other = fresh ? latest : latestIncoming;
    if (other && Date.parse(session.started) < Date.parse(other.ended))
      warnings.push({
        id: session.id,
        problem: `Study session overlaps ${other.id}`,
      });
    if (!latest || Date.parse(session.ended) > Date.parse(latest.ended))
      latest = session;
    if (
      fresh &&
      (!latestIncoming ||
        Date.parse(session.ended) > Date.parse(latestIncoming.ended))
    )
      latestIncoming = session;
  }
  return warnings;
}

export function prepareImport(
  input: unknown,
  existing: Item[],
  mode: ImportMode = "merge",
) {
  const { records } = parseBackup(input);
  const supplied = new Map<string, Item>();
  const previous = new Map(existing.map((item) => [item.id, item]));
  const candidates: Item[] = [];
  let duplicates = 0;
  for (const item of records) {
    const duplicate = supplied.get(item.id);
    const original = duplicate ?? previous.get(item.id);
    if (original && !equal(original, item))
      throw Error(
        `Conflicting record ID ${item.id} ${duplicate ? "within this backup" : "in this workspace"}.`,
      );
    if (original) duplicates++;
    else candidates.push(item);
    supplied.set(item.id, item);
  }
  if (
    mode === "restore" &&
    defaultImportMode(existing.filter((item) => !supplied.has(item.id))) !==
      "restore"
  )
    throw Error(
      "Restore requires an empty workspace, default subjects, or records already saved from this backup. Use merge for an existing workspace.",
    );

  const merged = [...existing, ...candidates];
  const byId = new Map(merged.map((item) => [item.id, item]));
  const incoming = new Set(candidates.map((item) => item.id));
  const problems = new Map<string, string>();
  const warnings: BackupIssue[] = [];
  const historicalAssessmentLinks = new Map<string, string>();
  const flag = (id: string, problem: string) => {
    if (incoming.has(id) && !problems.has(id)) problems.set(id, problem);
  };
  for (const [id, problem] of hierarchyProblems(merged)) flag(id, problem);
  const reviewIssues = reviewProblems(merged);
  for (const [id, problem] of reviewIssues) flag(id, problem);
  for (const { id, topic, problem } of topicRelationshipIssues(merged))
    flag(id, `${problem} (${topic})`);

  const dependents = new Map<string, Set<string>>();
  const link = (prerequisite: string, dependent: string) => {
    const group = dependents.get(prerequisite) ?? new Set<string>();
    group.add(dependent);
    dependents.set(prerequisite, group);
  };
  const existingChildren = new Set(
    itemsOf(existing, "topic").map((topic) => topic.parent),
  );
  const tracked = new Set(existing.flatMap(topicReferences));
  const reviewGroups = new Map<string, Item[]>();
  for (const [id, problem] of academicRelationshipIssues(merged))
    if (incoming.has(id)) flag(id, problem);
  for (const item of candidates) {
    for (const [id, expected] of backupDependencies(item)) {
      const target = byId.get(id);
      if (target?.kind !== expected) flag(item.id, `Missing ${expected} ${id}`);
      else if (target.track !== item.track)
        flag(item.id, `${expected} ${id} belongs to another track`);
      link(id, item.id);
    }
    if (
      item.kind === "topic" &&
      item.parent &&
      !existingChildren.has(item.parent)
    ) {
      const parent = previous.get(item.parent);
      if (
        parent?.kind === "topic" &&
        (parent.schedule || tracked.has(parent.id))
      )
        flag(item.id, `Parent ${parent.id} already has study history`);
    }
    if (item.kind === "block" && item.category && item.task) {
      const task = byId.get(item.task);
      if (
        task?.kind !== "task" ||
        task.track !== item.track ||
        task.date !== item.date ||
        task.startMinute !== undefined
      )
        warnings.push({
          id: item.id,
          problem: `Fixed block has an outdated task link (${item.task})`,
        });
      else link(task.id, item.id);
    }
    if (item.kind === "mistake" && item.assessment) {
      const problem = assessmentLinkProblem(item, byId.get(item.assessment));
      if (problem) {
        historicalAssessmentLinks.set(item.id, problem);
        warnings.push({
          id: item.id,
          problem: `${problem} (${item.assessment})`,
        });
      } else link(item.assessment, item.id);
    }
    const reviewTopic =
      item.kind === "topicReview" || (item.kind === "session" && item.reviewId)
        ? item.topic
        : item.kind === "topic" && item.schedule
          ? item.id
          : undefined;
    if (reviewTopic) {
      const group = reviewGroups.get(reviewTopic) ?? [];
      group.push(item);
      reviewGroups.set(reviewTopic, group);
      link(item.id, group[0].id);
      link(group[0].id, item.id);
      link(reviewTopic, item.id);
    }
  }
  for (const [topic, group] of reviewGroups) {
    const issue = reviewIssues.get(topic);
    if (issue) flag(group[0].id, issue);
    else if (group.length > groupLimit)
      flag(
        group[0].id,
        `Review history for ${topic} exceeds 400 linked records`,
      );
  }
  // Maps visit appended entries, so a skipped prerequisite propagates once.
  for (const id of problems.keys())
    for (const dependent of dependents.get(id) ?? [])
      flag(dependent, `Required linked record ${id} could not be restored`);
  const fresh = candidates.filter((item) => !problems.has(item.id));
  const unresolved = [...problems].map(([id, problem]) => ({ id, problem }));
  warnings.push(
    ...findOverlaps(
      [...existing, ...fresh],
      mode === "restore"
        ? new Set(supplied.keys())
        : new Set(fresh.map((item) => item.id)),
    ),
  );
  if (mode === "merge" && (unresolved.length || warnings.length)) {
    const { id, problem } = unresolved[0] ?? warnings[0];
    throw Error(`${problem} (${id}). Merge stopped before saving any records.`);
  }

  const reviewed = new Set(
    [...reviewGroups.values()].flat().map((item) => item.id),
  );
  const independent = fresh.filter((item) => !reviewed.has(item.id));
  const batch = (items: Item[]) =>
    Array.from({ length: Math.ceil(items.length / groupLimit) }, (_, index) =>
      items.slice(index * groupLimit, (index + 1) * groupLimit),
    );
  const topics = itemsOf(independent, "topic");
  const independentTopics = new Set(topics.map((topic) => topic.id));
  const orderedTopics: Item<"topic">[] = [];
  const waiting = new Map<string, number>();
  const followers = new Map<string, Item<"topic">[]>();
  for (const topic of topics) {
    const dependencies = new Set([topic.parent, ...(topic.prerequisiteIds ?? [])]);
    for (const id of dependencies) {
      if (!id || !independentTopics.has(id)) continue;
      waiting.set(topic.id, (waiting.get(topic.id) ?? 0) + 1);
      const children = followers.get(id) ?? [];
      children.push(topic);
      followers.set(id, children);
    }
    if (!waiting.has(topic.id)) orderedTopics.push(topic);
  }
  for (const topic of orderedTopics)
    for (const child of followers.get(topic.id) ?? []) {
      const left = waiting.get(child.id)! - 1;
      waiting.set(child.id, left);
      if (!left) orderedTopics.push(child);
    }
  if (orderedTopics.length !== topics.length)
    throw Error("Topic parents and prerequisites cannot depend on each other in a cycle.");
  const curriculum = [
    ...itemsOf(independent, "subject"),
    ...orderedTopics,
  ];
  const order: Kind[] = [
    "preferences",
    "learningBaseline",
    "commitment",
    "occurrence",
    "lesson",
    "exam",
    "assessment",
    "mistake",
    "retest",
    "deck",
    "card",
    "review",
    "problem",
    "attempt",
    "task",
    "block",
    "plannerDay",
    "milestone",
    "topicReview",
    "learningEvidence",
    "academicTarget",
  ];
  const rank = (kind: Kind) => {
    const idx = order.indexOf(kind);
    return idx === -1 ? order.length : idx;
  };
  const rest = independent
    .filter((item) => item.kind !== "subject" && item.kind !== "topic")
    .sort((a, b) => rank(a.kind) - rank(b.kind));
  const groups = [
    ...batch(curriculum),
    ...[...reviewGroups.values()].filter(
      (group) => !group.some((item) => problems.has(item.id)),
    ),
    ...batch(rest),
  ];
  return {
    fresh,
    duplicates,
    groups,
    warnings,
    unresolved,
    historicalAssessmentLinks,
  };
}

export type ImportPlan = ReturnType<typeof prepareImport>;

export async function writeImport(
  plan: ImportPlan,
  save: (group: Item[]) => Promise<number>,
) {
  let saved = 0;
  try {
    for (const group of plan.groups) saved += await save(group);
  } catch (error) {
    throw Error(
      `Saved ${saved} records before the import stopped. Preview the same backup again to continue. ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return saved;
}

export function exportBackup(records: Item[], unreadable = false) {
  const version = records.some(
    (record) =>
      (record.kind === "preferences" &&
        (record.personalRoutine !== undefined ||
          record.dayOverrides !== undefined)) ||
      (record.kind === "topicReview" && record.approvedDue !== undefined) ||
      (record.kind === "topic" && record.prerequisiteIds !== undefined) ||
      record.kind === "commitment" ||
      record.kind === "occurrence" ||
      record.kind === "academicTarget" || record.kind === "learningEvidence" || record.kind === "learningBaseline" ||
      (record.kind === "session" && record.classification !== undefined) ||
      (record.kind === "task" && record.assessment !== undefined) ||
      (record.kind === "lesson" && record.occurrence !== undefined) ||
      ((record.kind === "event" || record.kind === "exam") && record.durationMinutes !== undefined) ||
      (record.kind === "assessment" && (record.correction !== undefined || record.occurrence !== undefined)),
  )
    ? 3
    : 2;
  const contents = JSON.stringify({ version, records });
  const size = new TextEncoder().encode(contents).byteLength;
  const raw = (problem: string) => ({ contents, problem });
  if (size > backupByteLimit)
    return raw("This export exceeds the 30 MB restore limit.");
  try {
    const { warnings, unresolved } = prepareImport(
      { version, records },
      [],
      "restore",
    );
    if (unresolved.length || unreadable)
      return raw(
        `Some records require separate recovery (${unresolved.length} unresolved relationships${unreadable ? ", plus unreadable records" : ""}).`,
      );
    return { contents, warnings };
  } catch (error) {
    return raw(error instanceof Error ? error.message : String(error));
  }
}
