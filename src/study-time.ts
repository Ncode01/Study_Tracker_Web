import { itemsOf, type Item } from "./domain";

export type StudyTimeClassification = NonNullable<
  Item<"session">["classification"]
>;

export type StudyTimeInput = Pick<
  Item<"session">,
  "started" | "ended" | "seconds" | "classification" | "intervals"
>;

/** Existing saved sessions remain included as historical independent study. */
export function classifyStudyTime(
  session: StudyTimeInput,
  explicit?: StudyTimeClassification,
): StudyTimeClassification {
  return explicit ?? session.classification ?? "independent-study";
}

export function commitmentClassification(
  activity: Item<"commitment">["activity"],
): StudyTimeClassification {
  switch (activity) {
    case "tuition":
    case "required-recording":
      return "formal-class";
    case "paper":
      return "supervised-paper";
    case "optional-recording":
      return "independent-study";
    default:
      return "logistics";
  }
}

export function occurrenceExecution(item: Item<"occurrence">) {
  return (
    item.execution ??
    (item.actualMinutes && item.outcomeOn
      ? [{ date: item.outcomeOn, minutes: item.actualMinutes }]
      : [])
  );
}

export function occurrenceStudyCredits(items: Item[]) {
  const series = new Map(
    itemsOf(items, "commitment").map((item) => [item.id, item]),
  );
  const viewing = new Map<string, Item<"session">[]>();
  for (const session of itemsOf(items, "session")) {
    if (session.work?.kind !== "recording") continue;
    const group = viewing.get(session.work.id) ?? [];
    group.push(session);
    viewing.set(session.work.id, group);
  }
  return itemsOf(items, "occurrence").flatMap((item) => {
    const commitment = series.get(item.series);
    if (!commitment || item.cancelled) return [];
    const outcomes: Partial<
      Record<typeof commitment.activity, NonNullable<typeof item.outcome>[]>
    > = {
      tuition: ["attended"],
      paper: ["written"],
      "required-recording": ["partial", "completed"],
      "optional-recording": ["partial", "completed"],
    };
    if (!item.outcome || !outcomes[commitment.activity]?.includes(item.outcome))
      return [];
    return occurrenceExecution(item).flatMap(({ date, minutes }) => {
      const start = Date.parse(date + "T00:00:00+05:30");
      const timed = creditedSessions(viewing.get(item.id) ?? [], start, start + 86400000)
        .reduce((sum, credit) => sum + credit.seconds, 0);
      const seconds = Math.max(0, minutes * 60 - timed);
      return seconds ? [{
        date,
        subject: commitment.subject,
        subjectGroup: commitment.subjectGroup,
        classification: commitmentClassification(commitment.activity),
        seconds,
      }] : [];
    });
  });
}

export type OccurrenceStudyCredit = ReturnType<
  typeof occurrenceStudyCredits
>[number];

export function countsAsStudyTime(classification: StudyTimeClassification) {
  return classification !== "logistics";
}

export function studySpans(session: StudyTimeInput) {
  return session.intervals
    ? session.intervals.map(({ start, end }) => ({
        start: Date.parse(start), end: Date.parse(end),
      }))
    : [{ start: Date.parse(session.started), end: Date.parse(session.ended) }];
}

function weightedSpans(session: StudyTimeInput) {
  const spans = studySpans(session).filter(({ start, end }) => end > start && Number.isFinite(end - start));
  const length = spans.reduce((sum, span) => sum + span.end - span.start, 0);
  const density = length > 0 ? Math.min(1, session.seconds * 1000 / length) : 0;
  return spans.map((span) => ({ ...span, density }));
}

export function secondsWithin(session: StudyTimeInput, start: number, end: number) {
  return weightedSpans(session).reduce((sum, span) =>
    sum + Math.max(0, Math.min(end, span.end) - Math.max(start, span.start)) * span.density / 1000, 0);
}

/** Assign each overlapping instant once. Exact evidence takes priority over estimates. */
export function creditedSessions(
  sessions: Item<"session">[],
  start = -Infinity,
  end = Infinity,
  explicit: Readonly<Record<string, StudyTimeClassification>> = {},
) {
  const spans = sessions.flatMap((session) => {
    const classification = classifyStudyTime(session, explicit[session.id]);
    if (!countsAsStudyTime(classification)) return [];
    return weightedSpans(session).map((span) => ({
      ...span, start: Math.max(start, span.start), end: Math.min(end, span.end),
      session, classification,
    })).filter((span) => span.end > span.start);
  }).sort((a, b) => a.start - b.start || a.end - b.end);
  const credits = new Map<string, { session: Item<"session">; classification: StudyTimeClassification; seconds: number }>();
  let active: typeof spans = [];
  const boundaries = [...new Set(spans.flatMap(({ start, end }) => [start, end]))].sort((a, b) => a - b);
  let next = 0;
  for (let index = 0; index + 1 < boundaries.length; index++) {
    const from = boundaries[index];
    active = active.filter((span) => span.end > from);
    while (spans[next]?.start === from) active.push(spans[next++]);
    const primary = active.reduce<typeof spans[number] | undefined>((best, span) => {
      if (!best) return span;
      const order = Number(!!span.session.intervals) - Number(!!best.session.intervals) ||
        span.density - best.density || best.session.id.localeCompare(span.session.id);
      return order > 0 ? span : best;
    }, undefined);
    if (!primary) continue;
    const { session, classification, density } = primary;
    const seconds = (boundaries[index + 1] - from) * density / 1000;
    const prior = credits.get(session.id);
    credits.set(session.id, { session, classification, seconds: (prior?.seconds ?? 0) + seconds });
  }
  return [...credits.values()];
}
