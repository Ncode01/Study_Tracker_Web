import { academicGraph } from "./academic-graph";
import {
  learningOf,
  type LessonIndex,
  type TopicIndex,
  dayDistance,
  reviewEstimate,
  type Preferences,
} from "./al";
import { dayKey, shiftDay, weekStart } from "./calculations";
import { curriculumVersion, journeySubjects } from "./journey-catalog";
import {
  subjectMatches,
  weightedByKey,
  weightedByNode,
  type WeightedConcept,
} from "./curriculum-weights";
import { itemsOf, type Item } from "./domain";
import { creditedSessions } from "./study-time";

export const isReady = (state?: Item<"topic">["learning"]) =>
  state === "Practicing" || state === "Confident";
export const dayStart = (date: string) => Date.parse(`${date}T00:00:00+05:30`);
export const subjectName = (id: string) =>
  id === "al-2028-temp-ai-olympiad"
    ? "AI Olympiad"
    : (journeySubjects.find((subject) => subject.id === id)?.title ?? id);
export const periodsOf = (row: { periods: number | null }) => row.periods ?? 0;
export const rounded = (value: number) => Math.round(value * 10) / 10;
export const percent = (done: number, total: number) =>
  total ? rounded((100 * done) / total) : null;

type Taught = { school?: string; tuition: Map<string, string> };
type Transition = {
  date: string;
  ready: boolean;
  previous: boolean;
  sessionId?: string;
  created: string;
};
const earliest = (a: string | undefined, b: string) => (!a || b < a ? b : a);
const append = <T>(map: Map<string, T[]>, key: string, value: T) => {
  const group = map.get(key);
  if (group) group.push(value);
  else map.set(key, [value]);
};

export function indexNotebook(
  items: Item[],
  topics: TopicIndex,
  lessons: LessonIndex,
  today: string,
) {
  const graph = academicGraph(topics);
  const state = new Map<string, Item<"topic">>();
  const keyForTopic = new Map<string, string>();
  for (const [node, topic] of graph.topicByNode) {
    const key = weightedByNode.get(node)?.key;
    if (!key || !topics.leafIds.has(topic.id)) continue;
    state.set(key, topic);
    keyForTopic.set(topic.id, key);
  }
  // Keep explicit historical scope for retired topics. Archived topics still
  // have dated lessons and reviews; they contribute no current readiness.
  for (const topic of topics.byId.values()) {
    if (
      !topic.archived ||
      !topic.curriculumKey ||
      state.has(topic.curriculumKey)
    )
      continue;
    if (weightedByKey.get(topic.curriculumKey)?.node.subject === topic.subject)
      keyForTopic.set(topic.id, topic.curriculumKey);
  }
  const series = new Map(
    itemsOf(items, "commitment").map((row) => [row.id, row.title]),
  );
  const occurrences = new Map(
    itemsOf(items, "occurrence").map((row) => [row.id, row]),
  );
  const tuition = new Map<string, string>();
  const taught = new Map<string, Taught>();
  for (const lesson of [...lessons.bySubject.values()].flat()) {
    const occurrence = occurrences.get(lesson.occurrence ?? "");
    if (lesson.date > today || occurrence?.cancelled) continue;
    const source = occurrence?.series ?? "unspecified";
    for (const topic of lesson.topicIds) {
      const key = keyForTopic.get(topic);
      if (!key || weightedByKey.get(key)?.node.subject !== lesson.subject)
        continue;
      const coverage = taught.get(key) ?? {
        tuition: new Map<string, string>(),
      };
      if (lesson.source === "school")
        coverage.school = earliest(coverage.school, lesson.date);
      else {
        tuition.set(
          source,
          series.get(source) ?? "Tuition · class unspecified",
        );
        coverage.tuition.set(
          source,
          earliest(coverage.tuition.get(source), lesson.date),
        );
      }
      taught.set(key, coverage);
    }
  }
  const reviews = new Map<string, Item<"topicReview">[]>();
  for (const review of itemsOf(items, "topicReview").sort(
    (a, b) => a.date.localeCompare(b.date) || a.sequence - b.sequence,
  )) {
    const key = keyForTopic.get(review.topic);
    if (
      key &&
      review.date <= today &&
      weightedByKey.get(key)?.node.subject === review.subject
    )
      append(reviews, key, review);
  }
  const baseline = itemsOf(items, "learningBaseline")[0];
  const transitions = new Map<string, Transition[]>();
  const evidence = itemsOf(items, "learningEvidence").sort(
    (a, b) => a.created.localeCompare(b.created) || a.id.localeCompare(b.id),
  );
  for (const event of evidence) {
    const key = event.curriculumKey ?? keyForTopic.get(event.topicIdentity);
    if (!key || weightedByKey.get(key)?.node.subject !== event.subject)
      continue;
    const ready = isReady(event.resulting),
      previous = isReady(event.previous);
    const date = dayKey(new Date(event.created));
    if (ready === previous || date > today) continue;
    append(transitions, key, {
      date,
      ready,
      previous,
      sessionId: event.sessionId,
      created: event.created,
    });
  }
  const observed = new Set(baseline?.ready ?? []);
  if (baseline)
    for (const [key, events] of transitions) {
      const final = events
        .filter((event) => event.created > baseline.created)
        .at(-1);
      if (!final) continue;
      if (final.ready) observed.add(key);
      else observed.delete(key);
    }
  const historyMismatch = new Set<string>();
  if (baseline)
    for (const key of new Set([...state.keys(), ...observed])) {
      const topic = state.get(key);
      if (observed.has(key) !== Boolean(topic && isReady(learningOf(topic))))
        historyMismatch.add(key);
    }
  return {
    graph,
    state,
    keyForTopic,
    tuition,
    taught,
    reviews,
    transitions,
    baseline,
    historyMismatch,
    baselineDate: baseline ? dayKey(new Date(baseline.created)) : undefined,
    sessions: itemsOf(items, "session"),
    today,
  };
}

export type NotebookIndex = ReturnType<typeof indexNotebook>;

export function coverageRows(
  scope: WeightedConcept[],
  index: NotebookIndex,
  tuitionSource: string,
) {
  return scope.map((weight) => {
    const topic = index.state.get(weight.key);
    const taught = index.taught.get(weight.key);
    const school = taught?.school;
    const tuition =
      tuitionSource === "all"
        ? [...(taught?.tuition.values() ?? [])].sort()[0]
        : taught?.tuition.get(tuitionSource);
    const reviews = index.reviews.get(weight.key) ?? [];
    const successful = reviews.filter((row) => row.outcome === "Confident");
    const learning = topic ? learningOf(topic) : undefined;
    return {
      ...weight,
      topic,
      learning,
      ready: isReady(learning),
      school,
      tuition,
      taught:
        school && tuition ? earliest(school, tuition) : (school ?? tuition),
      reviews,
      successful,
    };
  });
}
export type CoverageRow = ReturnType<typeof coverageRows>[number];

export function summarizeCoverage(
  rows: CoverageRow[],
  prefs: Preferences,
  today: string,
  rounds = 1,
) {
  const selected = (choose: (row: CoverageRow) => unknown) =>
    rows.reduce((total, row) => total + (choose(row) ? periodsOf(row) : 0), 0);
  const total = selected(() => true);
  const independent = selected((row) => row.ready);
  const overdue = rows.filter(
    (row) => row.topic?.schedule && row.topic.schedule.due < today,
  );
  const dueToday = rows.filter((row) => row.topic?.schedule?.due === today);
  const revisionDebt = selected((row) => row.ready && !row.successful.length);
  return {
    total,
    independent,
    school: selected((row) => row.school),
    tuition: selected((row) => row.tuition),
    revised: [1, 2, 3].map((round) =>
      selected((row) => row.successful.length >= round),
    ),
    revisedReady: [1, 2, 3].map((round) =>
      selected((row) => row.ready && row.successful.length >= round),
    ),
    debt: selected((row) => row.taught && !row.ready),
    revisionDebt,
    laterDebt: selected(
      (row) =>
        row.ready &&
        row.successful.length > 0 &&
        row.successful.length < rounds,
    ),
    unknown: rows.filter((row) => row.periods === null).length,
    overdue: overdue.length,
    dueToday: dueToday.length,
    overdueMinutes: overdue.reduce(
      (sum, row) => sum + reviewEstimate(row.topic!, prefs),
      0,
    ),
  };
}

export function baselineRecord(index: NotebookIndex): Item<"learningBaseline"> {
  return {
    kind: "learningBaseline",
    id: "learning-baseline",
    track: "al-2028",
    created: new Date().toISOString(),
    ready: [...index.state]
      .filter(([, topic]) => isReady(learningOf(topic)))
      .map(([key]) => key)
      .sort(),
  };
}

type Bucket = {
  date: string;
  from: string;
  to: string;
  independent: number | null;
  school: number | null;
  tuition: number | null;
  revision: number | null;
  newly: number | null;
  net: number | null;
  recovery: number | null;
  taught: number | null;
  corrections: number | null;
  debt: number | null;
  matched: number;
  hours: number;
  unmatchedHours: number;
  ratio: number | null;
  inverse: number | null;
  sessions: number;
  reviewPeriods: number;
  Confident: number;
  Struggled: number;
  Forgot: number;
  Learned: number;
};

function buckets(from: string, to: string, weekly: boolean) {
  const result: Bucket[] = [];
  for (let date = from; date <= to;) {
    const last = weekly ? shiftDay(weekStart(date), 6) : date;
    const end = last < to ? last : to;
    result.push({
      date: weekly ? weekStart(date) : date,
      from: date,
      to: end,
      independent: null,
      school: 0,
      tuition: 0,
      revision: 0,
      newly: null,
      net: null,
      recovery: null,
      taught: null,
      corrections: null,
      debt: null,
      matched: 0,
      hours: 0,
      unmatchedHours: 0,
      ratio: null,
      inverse: null,
      sessions: 0,
      reviewPeriods: 0,
      Confident: 0,
      Struggled: 0,
      Forgot: 0,
      Learned: 0,
    });
    date = shiftDay(end, 1);
  }
  return result;
}

export function attributableKey(
  session: Item<"session">,
  index: NotebookIndex,
) {
  if (
    session.purpose !== "Learning" ||
    session.work?.kind === "recording" ||
    session.paperStudy
  )
    return;
  const ids = new Set(
    [session.topic, ...(session.topicIds ?? [])].filter(Boolean),
  );
  if (ids.size !== 1 || !session.topic) return;
  const key = index.keyForTopic.get(session.topic);
  return key && index.state.get(key)?.subject === session.subject
    ? key
    : undefined;
}

export function notebookHistory(
  rows: CoverageRow[],
  index: NotebookIndex,
  from: string,
  to: string,
  subject: string,
  weekly = true,
  includeTime = true,
) {
  const result = buckets(from, to, weekly);
  const keyScope = new Set(rows.map((row) => row.key));
  const known = new Set(index.baseline?.ready ?? []);
  const completedSessions = new Map<
    string,
    { periods: number; date: string }
  >();
  const baseline = index.baselineDate;
  for (const row of rows) {
    const weight = periodsOf(row);
    const events = index.transitions.get(row.key) ?? [];
    let final = known.has(row.key);
    let completed =
      final ||
      events.some(
        (event) =>
          index.baseline &&
          event.created <= index.baseline.created &&
          (event.previous || event.ready),
      );
    let next = 0;
    while (
      events[next] &&
      index.baseline &&
      events[next].created <= index.baseline.created
    )
      next++;
    for (const bucket of result) {
      if (row.school && row.school <= bucket.to) bucket.school! += weight;
      if (row.tuition && row.tuition <= bucket.to) bucket.tuition! += weight;
      if (row.successful[0]?.date <= bucket.to) bucket.revision! += weight;
      for (const review of row.reviews) {
        if (review.date < bucket.from || review.date > bucket.to) continue;
        bucket[review.outcome]++;
        if (review.outcome === "Confident") bucket.reviewPeriods += weight;
      }
      if (!baseline || bucket.to < baseline) continue;
      bucket.independent ??= 0;
      bucket.debt ??= 0;
      const reliableMovement = bucket.from > baseline;
      if (reliableMovement) {
        bucket.newly ??= 0;
        bucket.net ??= 0;
        bucket.taught ??= 0;
        bucket.recovery ??= 0;
        bucket.corrections ??= 0;
      }
      // A lesson and a readiness update on the same Colombo date have no
      // reliable order; classify their joint effect from the end-of-day state.
      let readyWhenTaught = final;
      while (events[next] && events[next].date <= bucket.to) {
        const event = events[next++];
        if (row.taught && event.date <= row.taught)
          readyWhenTaught = event.ready;
        if (event.ready === final) continue;
        final = event.ready;
        if (reliableMovement && event.date >= bucket.from) {
          bucket.net! += final ? weight : -weight;
          if (row.taught && row.taught < event.date) {
            if (final) bucket.recovery! -= weight;
            else bucket.corrections! += weight;
          }
          if (final && !completed) {
            bucket.newly! += weight;
            if (event.sessionId)
              completedSessions.set(event.sessionId, {
                date: event.date,
                periods: weight,
              });
          }
        }
        completed ||= final;
      }
      if (
        reliableMovement &&
        row.taught &&
        row.taught >= bucket.from &&
        row.taught <= bucket.to &&
        !readyWhenTaught
      )
        bucket.taught! += weight;
      if (final) bucket.independent += weight;
      else if (row.taught && row.taught <= bucket.to) bucket.debt += weight;
    }
  }
  if (rows.some((row) => index.historyMismatch.has(row.key))) {
    for (const bucket of result) {
      if (bucket.to === baseline) continue;
      bucket.independent = null;
      bucket.debt = null;
      bucket.taught = null;
      bucket.recovery = null;
      bucket.corrections = null;
      bucket.newly = null;
      bucket.net = null;
    }
  }
  if (!includeTime) return result;
  for (const bucket of result) {
    const credits = creditedSessions(
      index.sessions,
      dayStart(bucket.from),
      dayStart(shiftDay(bucket.to, 1)),
    );
    for (const { session, seconds, classification } of credits) {
      if (
        classification !== "independent-study" ||
        !subjectMatches(session.subject, subject)
      )
        continue;
      const key = attributableKey(session, index);
      if (!key || !keyScope.has(key)) {
        bucket.unmatchedHours += seconds / 3600;
        continue;
      }
      bucket.hours += seconds / 3600;
      bucket.sessions++;
      const linked = completedSessions.get(session.id);
      if (linked && linked.date >= bucket.from && linked.date <= bucket.to)
        bucket.matched += linked.periods;
    }
    if (bucket.newly !== null && bucket.sessions && bucket.hours >= 5 / 60) {
      bucket.ratio = bucket.matched / bucket.hours;
      if (bucket.matched > 0) bucket.inverse = bucket.hours / bucket.matched;
    }
  }
  return result;
}

export function observedLearning(
  rows: CoverageRow[],
  index: NotebookIndex,
  days: number,
) {
  const from = shiftDay(index.today, 1 - days);
  const span = notebookHistory(
    rows,
    index,
    from,
    index.today,
    "all",
    false,
  ).filter((row) => row.newly !== null);
  const completed = span.filter((row) => row.matched > 0);
  const sample = completed.length;
  const periods = span.reduce((sum, row) => sum + row.matched, 0);
  const hours = span.reduce((sum, row) => sum + row.hours, 0);
  return {
    sample,
    days: span.length,
    periodRate: sample >= 3 ? periods / Math.max(1, span.length) : undefined,
    estimate: sample >= 3 && hours > 0 ? hours / periods : undefined,
    observedHours: hours,
    weeks: dayDistance(from, index.today) / 7,
  };
}

export function targetsIn(items: Item[]) {
  const records = itemsOf(items, "academicTarget");
  const superseded = new Set(records.map((record) => record.previous));
  return records
    .filter((record) => !superseded.has(record.id))
    .sort(
      (a, b) =>
        Number(a.archived) - Number(b.archived) ||
        b.created.localeCompare(a.created),
    );
}

export function scopeForTarget(
  target: Item<"academicTarget">,
): WeightedConcept[] {
  return target.scope.map(({ key, subject, periods }) => {
    const current = weightedByKey.get(key);
    if (current) return { ...current, periods };
    const missing = key.replace(curriculumVersion + "/", "");
    return {
      key,
      periods,
      allocatedPeriods: null,
      officialPeriods: null,
      provenance: "unknown",
      curriculumVersion: target.curriculumVersion,
      weightVersion: target.weightVersion,
      group: missing,
      lesson: missing,
      level: "unavailable",
      method: "Saved target scope",
      source: "",
      node: {
        id: missing,
        title: missing,
        subject,
        parent: "",
        kind: "concept",
      },
    };
  });
}
