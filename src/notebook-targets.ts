import { dayDistance, reviewEstimate, type Preferences } from "./al";
import { pendingAcademicWork } from "./academic-workload";
import { dayKey, shiftDay } from "./calculations";
import { subjectMatches } from "./curriculum-weights";
import { itemsOf, type Item } from "./domain";
import {
  availableSlots,
  agendaForRange,
  dayAvailability,
  minuteOfDayColombo,
  pendingTravelMinutes,
  recoveryRemaining,
  routineAvailability,
  taskCompleted,
} from "./planning";
import {
  coverageRows,
  dayStart,
  observedLearning,
  periodsOf,
  scopeForTarget,
  type CoverageRow,
  type NotebookIndex,
} from "./notebook-analytics";
import { creditedSessions } from "./study-time";

type Target = Item<"academicTarget">;
export const defaultAssumptions = {
  learningHours: 0.75,
  revisionHours: 0.25,
  buffer: 10,
  observationDays: 28,
};

export function targetWorkload(
  target: Target,
  index: NotebookIndex,
  items: Item[],
  prefs: Preferences,
) {
  const rows = coverageRows(scopeForTarget(target), index, "all");
  const required =
    (rows.reduce((sum, row) => sum + periodsOf(row), 0) * target.coverage) /
    100;
  const ready = rows.reduce(
    (sum, row) => sum + (row.ready ? periodsOf(row) : 0),
    0,
  );
  const observed = observedLearning(rows, index, target.observationDays);
  const unknown = rows.filter(
    (row) => row.periods === null || !row.source,
  ).length;
  const learnedScope = new Set(
    rows.filter((row) => row.ready).map((row) => row.key),
  );
  const existing = pendingAcademicWork(items, index.today, prefs);
  const recoveryScope = new Map(
    itemsOf(items, "lesson").map((lesson) => [
      lesson.id,
      recoveryRemaining(lesson, items),
    ]),
  );
  const chosen: CoverageRow[] = [];
  const missingPrerequisites = new Map<string, number>();
  let covered = ready;
  const unready = rows
    .filter((row) => !row.ready && row.periods !== null)
    .sort(
      (a, b) =>
        Number(Boolean(b.taught)) - Number(Boolean(a.taught)) ||
        periodsOf(b) - periodsOf(a) ||
        a.key.localeCompare(b.key),
    );
  for (const row of unready) {
    if (covered >= required - 0.000001) break;
    chosen.push(row);
    learnedScope.add(row.key);
    covered += periodsOf(row);
  }
  const chosenKeys = new Set(chosen.map((row) => row.key));
  const rowByKey = new Map(rows.map((row) => [row.key, row]));
  for (const id of index.graph.recovery(chosen.map((row) => row.node.id))) {
    const key = `${target.curriculumVersion}/${id}`;
    if (chosenKeys.has(key) || learnedScope.has(key)) continue;
    missingPrerequisites.set(key, index.state.get(key)?.minutes ?? 30);
  }
  const reviewKeys = new Set(
    rows
      .filter(
        (row) =>
          learnedScope.has(row.key) && row.successful.length < target.rounds,
      )
      .map((row) => row.key),
  );
  const subjectIds = [...new Set(rows.map((row) => row.node.subject))];
  const remaining = subjectIds.map((subject) => {
    const scoped = rows.filter((row) => row.node.subject === subject);
    const calibration =
      subjectIds.length === 1
        ? observed
        : observedLearning(scoped, index, target.observationDays);
    const measured = !target.overrides && calibration.estimate !== undefined;
    const learningHours = measured
      ? calibration.estimate!
      : target.learningHours;
    const withinObservation = shiftDay(index.today, 1 - target.observationDays);
    const measuredReviews = scoped.flatMap((row) =>
      row.successful
        .filter(
          (review) =>
            review.date >= withinObservation &&
            review.minutes &&
            periodsOf(row) > 0,
        )
        .map((review) => ({
          minutes: review.minutes!,
          periods: periodsOf(row),
          date: review.date,
        })),
    );
    const revisionMeasured =
      !target.overrides &&
      new Set(measuredReviews.map((row) => row.date)).size >= 3;
    const revisionHours = revisionMeasured
      ? measuredReviews.reduce((sum, row) => sum + row.minutes, 0) /
        60 /
        measuredReviews.reduce((sum, row) => sum + row.periods, 0)
      : target.revisionHours;
    const selected = chosen.filter((row) => row.node.subject === subject);
    const periods = selected.reduce((sum, row) => sum + periodsOf(row), 0);
    const revision = scoped.reduce((sum, row) => {
      if (!learnedScope.has(row.key)) return sum;
      const outstanding = Math.max(0, target.rounds - row.successful.length);
      if (!outstanding) return sum;
      const scheduledEstimate = row.topic?.schedule
        ? reviewEstimate(row.topic, prefs) / 60
        : undefined;
      return (
        sum +
        outstanding * (scheduledEstimate ?? periodsOf(row) * revisionHours)
      );
    }, 0);
    return {
      subject,
      periods,
      learning: periods * learningHours,
      revision,
      actualPace:
        calibration.periodRate === undefined
          ? null
          : calibration.periodRate * 7,
      learningHours,
      measured,
      sample: calibration.sample,
      revisionHours,
      revisionMeasured,
      revisionSamples: measuredReviews.length,
    };
  });
  const obligations = existing.filter((work) => {
    if (
      !work.subject ||
      !subjectMatches(work.subject, target.subjectScope) ||
      (work.placed ?? work.date) > target.deadline
    )
      return false;
    const key = index.keyForTopic.get(work.topic ?? "");
    if (work.work?.kind === "recovery")
      return (
        (recoveryScope.get(work.work.id) ?? []).some((id) =>
          chosenKeys.has(index.keyForTopic.get(id) ?? ""),
        ) ||
        (recoveryScope.get(work.work.id) ?? []).some((id) =>
          index.keyForTopic.has(id),
        )
      );
    if (
      work.purpose === "Revising" &&
      key &&
      target.rounds > (rowByKey.get(key)?.successful.length ?? target.rounds) &&
      learnedScope.has(key)
    )
      return false;
    return (
      work.purpose === "Revising" ||
      Boolean(work.work) ||
      Boolean(work.assessment) ||
      Boolean(work.occurrence)
    );
  });
  const learning = remaining.reduce((sum, row) => sum + row.learning, 0);
  const revision = remaining.reduce((sum, row) => sum + row.revision, 0);
  const formal = obligations.filter(
    (work) =>
      work.occurrence?.activity === "required-recording" ||
      work.occurrence?.activity === "paper",
  );
  const additional =
    (obligations
      .filter((work) => !work.placed && !formal.includes(work))
      .reduce((sum, work) => {
        if (work.work?.kind !== "recovery") return sum + work.minutes;
        const scope = recoveryScope.get(work.work.id) ?? [];
        const overlap = scope.reduce((minutes, id) => {
          const key = index.keyForTopic.get(id) ?? "";
          const row = rowByKey.get(key);
          const estimate = remaining.find(
            (subject) => subject.subject === row?.node.subject,
          );
          return row && estimate && chosenKeys.has(key)
            ? minutes + 60 * periodsOf(row) * estimate.learningHours
            : minutes;
        }, 0);
        return sum + Math.max(0, work.minutes - overlap);
      }, 0) +
      [...missingPrerequisites.values()].reduce(
        (sum, minutes) => sum + minutes,
        0,
      )) /
    60;
  const total = (learning + revision + additional) * (1 + target.buffer / 100);
  const targetPeriods = target.scope.reduce(
    (sum, row) => sum + periodsOf(row),
    0,
  );
  const revised = rows.reduce(
    (sum, row) =>
      sum +
      (target.rounds && row.successful.length >= target.rounds
        ? periodsOf(row)
        : 0),
    0,
  );
  return {
    rows,
    remaining,
    required,
    targetPeriods,
    ready,
    revised,
    learning,
    revision,
    total,
    additional,
    chosen,
    learnedScope,
    reviewKeys,
    observed,
    unknown,
    obligations,
    missingPrerequisites,
  };
}
export type TargetWorkload = ReturnType<typeof targetWorkload>;

export function targetCapacity(
  items: Item[],
  index: NotebookIndex,
  work: TargetWorkload,
  now: Date,
  through: string,
) {
  const start = dayKey(now),
    agenda = agendaForRange(items, start, through, start);
  const tasks = new Map(itemsOf(items, "task").map((task) => [task.id, task]));
  const desired = new Set(work.chosen.map((row) => row.key));
  const outstandingReviews = new Set(
    work.rows
      .filter((row) => work.reviewKeys.has(row.key))
      .map((row) => row.key),
  );
  const placed = new Set<string>();
  const lessonById = new Map(
    itemsOf(items, "lesson").map((row) => [row.id, row]),
  );
  const reserved = work.obligations.filter(
    (row) =>
      row.occurrence &&
      (row.occurrence.activity === "required-recording" ||
        row.occurrence.activity === "paper") &&
      !row.placed,
  );
  const actualToday = creditedSessions(
    index.sessions,
    dayStart(start),
    dayStart(shiftDay(start, 1)),
  ).reduce(
    (sum, entry) =>
      sum +
      (entry.classification === "independent-study" ? entry.seconds / 60 : 0),
    0,
  );
  const result: {
    date: string;
    reusable: number;
    available: number;
    potential: number;
    windowMinutes: number;
    known: boolean;
    confirmed: boolean;
  }[] = [];
  for (let date = start; date <= through; date = shiftDay(date, 1)) {
    const confirmed = dayAvailability(items, date);
    const routine = routineAvailability(items, date, start);
    const saved = confirmed ?? routine.window;
    const window =
      saved &&
      ("startMinute" in saved
        ? { start: saved.startMinute, end: saved.endMinute }
        : saved);
    const confirmedRoutine = Boolean(
      itemsOf(items, "preferences")[0]?.personalRoutine,
    );
    const known = Boolean(
      confirmed || (confirmedRoutine && (window || routine.dayType === "rest")),
    );
    const cap =
      confirmed?.focusBudgetMinutes ??
      (known && routine.dayType !== "rest" ? Infinity : 0);
    let available = 0,
      reusable = 0,
      potential = 0,
      windowMinutes = 0;
    if (window && cap > 0) {
      const clipped = {
        ...window,
        start: Math.max(
          window.start,
          date === start ? minuteOfDayColombo(now) : 0,
        ),
      };
      const rows = agenda.get(date) ?? [];
      const busy = rows.flatMap(({ slot }) => (slot ? [slot] : []));
      const reusableSlots = rows.flatMap(({ item, slot, study }) => {
        const task =
          item.kind === "task"
            ? item
            : item.kind === "block"
              ? tasks.get(item.task ?? "")
              : undefined;
        if (
          !slot ||
          !study ||
          !task ||
          placed.has(task.id) ||
          taskCompleted(task, items)
        )
          return [];
        const key = index.keyForTopic.get(task.topic ?? "");
        const source =
          task.work?.kind === "recovery" &&
          (lessonById
            .get(task.work.id)
            ?.topicIds.some((id) =>
              desired.has(index.keyForTopic.get(id) ?? ""),
            ) ??
            false);
        if (
          source ||
          (key &&
            (task.purpose === "Revising"
              ? outstandingReviews.has(key) && work.revision > 0
              : desired.has(key)))
        ) {
          placed.add(task.id);
          return [slot];
        }
        return [];
      });
      const width = Math.max(0, clipped.end - clipped.start);
      windowMinutes = width;
      const sum = (slots: { start: number; end: number }[]) =>
        slots.reduce((total, slot) => total + slot.end - slot.start, 0);
      const occupied = width - sum(availableSlots(clipped, busy));
      reusable = width - sum(availableSlots(clipped, reusableSlots));
      const independentSlots = rows.flatMap(({ slot, study, item }) =>
        slot && study && item.kind !== "scheduled" ? [slot] : [],
      );
      const committedStudy =
        width - sum(availableSlots(clipped, independentSlots));
      const budget = Math.max(
        0,
        cap - (date === start ? actualToday : 0) - committedStudy + reusable,
      );
      const other = reserved
        .filter((row) => row.date === date)
        .reduce((sum, row) => sum + row.minutes, 0);
      potential = Math.max(
        0,
        width -
          occupied +
          reusable -
          pendingTravelMinutes(rows, clipped) -
          other,
      );
      available = Math.min(budget, potential);
      reusable = Math.min(available, reusable);
    }
    result.push({
      date,
      reusable,
      available,
      potential,
      windowMinutes,
      known,
      confirmed: Boolean(confirmed),
    });
  }
  return result;
}

export function forecastTarget(
  target: Target,
  work: TargetWorkload,
  capacity: ReturnType<typeof targetCapacity>,
  today: string,
  extraMinutes: number,
) {
  const within = capacity.filter((row) => row.date <= target.deadline);
  const available = within.reduce((sum, day) => sum + day.available / 60, 0);
  const potential = within.reduce((sum, day) => sum + day.potential / 60, 0);
  const confirmed = within
    .filter((day) => day.confirmed)
    .reduce((sum, day) => sum + day.available / 60, 0);
  const planned = within.reduce((sum, day) => sum + day.reusable / 60, 0);
  const unknownDays = within.filter((day) => !day.known).length;
  const futureDays = Math.max(0, dayDistance(today, target.deadline) + 1);
  const actualHoursPerDay =
    work.observed.periodRate === undefined ||
    work.observed.estimate === undefined
      ? undefined
      : work.observed.periodRate * work.observed.estimate;
  let accumulated = 0;
  let scenarioTotal = 0;
  let completion: string | undefined =
    work.total < 0.000001 ? today : undefined;
  let scenario: string | undefined = completion;
  let confirmedCompletion: string | undefined = completion;
  let plusThirty: string | undefined = completion;
  let plusHour: string | undefined = completion;
  let confirmedTotal = 0,
    thirtyTotal = 0,
    hourTotal = 0;
  const trajectory = capacity.map((day) => {
    if (actualHoursPerDay !== undefined)
      accumulated += Math.min(day.available / 60, actualHoursPerDay);
    // Additional time is a hypothetical allocation on days with a known study window.
    if (day.confirmed) confirmedTotal += day.available / 60;
    if (day.known && day.available > 0) {
      const base = Math.min(
        day.available / 60,
        actualHoursPerDay ?? day.available / 60,
      );
      const maximum = day.potential / 60;
      scenarioTotal += Math.min(maximum, base + extraMinutes / 60);
      thirtyTotal += Math.min(maximum, base + 0.5);
      hourTotal += Math.min(maximum, base + 1);
    }
    if (!confirmedCompletion && confirmedTotal >= work.total)
      confirmedCompletion = day.date;
    if (!plusThirty && thirtyTotal >= work.total) plusThirty = day.date;
    if (!plusHour && hourTotal >= work.total) plusHour = day.date;
    if (!completion && accumulated >= work.total) completion = day.date;
    if (!scenario && scenarioTotal >= work.total) scenario = day.date;
    return {
      date: day.date,
      forecast:
        actualHoursPerDay === undefined
          ? null
          : Math.max(0, work.total - accumulated),
      scenario: Math.max(0, work.total - scenarioTotal),
    };
  });
  const feasibility = work.unknown
    ? "Scope needs reconciliation"
    : work.total < 0.000001
      ? "Target complete"
      : target.deadline < today
        ? "Deadline passed"
        : available < work.total && unknownDays
          ? "Capacity incomplete"
          : available < work.total
            ? "Capacity shortfall"
            : !completion
              ? "Capacity fits · pace uncertain"
              : completion > target.deadline
                ? "Observed pace falls short"
                : "On track at observed pace";
  const studyDays = within.filter((day) => day.available > 0).length;
  return {
    available,
    potential,
    confirmed,
    planned,
    unknownDays,
    futureDays,
    completion,
    scenario,
    trajectory,
    feasibility,
    studyDays,
    confirmedCompletion,
    plusThirty,
    plusHour,
    requiredPace: futureDays
      ? (work.remaining.reduce((sum, row) => sum + row.periods, 0) * 7) /
        futureDays
      : null,
  };
}
