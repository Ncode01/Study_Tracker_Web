import { dayKey, shiftDay } from "./calculations";
import { agendaForRange } from "./planning";
import { type Preferences } from "./al";
import { itemsOf, type Item } from "./domain";
import { creditedSessions, occurrenceStudyCredits } from "./study-time";

export type PacePoint = {
  label: string;
  minute: number;
  actual: number | null;
  projected: number | null;
  needed: number | null;
  best: number | null;
  avg: number | null;
};

export type TodayPaceResult = {
  day: string;
  isToday: boolean;
  isFuture: boolean;
  points: PacePoint[];
  nowLabel: string | null;
  actualSoFarHours: number;
  targetHours: number;
  bestDayHours: number | null;
  bestDayDate: string | null;
  avgDayHours: number | null;
  activeDayCount: number;
  projectedEndHours: number | null;
  currentPaceMinPerHr: number | null;
  neededPaceMinPerHr: number | null;
  windowStartMinute: number;
  windowEndMinute: number;
  statusLabel: string;
};

export type JournalRangeStats = {
  currentStreakDays: number;
  bestStreakDays: number;
  targetHitDays: number;
  eligibleTargetDays: number;
  focusPurityPct: number | null;
  totalPlannedHours: number;
  totalActualHours: number;
  adherencePct: number | null;
  totalIndependentHours: number;
  totalFormalClassHours: number;
  totalSupervisedPaperHours: number;
  totalAcademicHours: number;
  breakdown: {
    date: string;
    independent: number;
    formal: number;
    paper: number;
  }[];
};

const dayStartMs = (date: string) => Date.parse(`${date}T00:00:00+05:30`);
const round2 = (n: number) => Math.round(n * 100) / 100;
const formatMin = (m: number) =>
  m >= 1440
    ? "24:00"
    : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function colomboMinutesNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Colombo",
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return Math.max(0, Math.min(1440, h * 60 + m));
}

function studyWindowForDay(date: string, prefs: Preferences) {
  const routine = prefs.personalRoutine;
  if (!routine) return { start: 16 * 60, end: 22 * 60 };
  const override = prefs.dayOverrides?.[date];
  const weekday = new Date(`${date}T12:00:00+05:30`).getUTCDay(); // 0=Sun..6=Sat
  const isSchool =
    override === "school"
      ? true
      : override
        ? false
        : routine.schoolWeekdays.includes(weekday === 0 ? 7 : weekday);
  if (isSchool) {
    return {
      start: routine.schoolStudyStartMinute,
      end: routine.schoolStudyEndMinute,
    };
  }
  if (
    routine.nonSchoolStudyStartMinute != null &&
    routine.nonSchoolStudyEndMinute != null &&
    routine.nonSchoolStudyEndMinute > routine.nonSchoolStudyStartMinute
  ) {
    return {
      start: routine.nonSchoolStudyStartMinute,
      end: routine.nonSchoolStudyEndMinute,
    };
  }
  return { start: 8 * 60, end: 21 * 60 };
}

/**
 * Computes intraday cumulative pace, live timer preview, current/needed pace
 * projections, and invariant Best/Average day curves matching Android's
 * `JournalAnalytics.computeTodayPace`.
 */
export function computeTodayPace(input: {
  sessions: Item<"session">[];
  day: string;
  today: string;
  prefs: Preferences;
  plannerDay?: Item<"plannerDay">;
  nowMinutesOverride?: number;
  liveActiveSeconds?: number;
}): TodayPaceResult {
  const {
    sessions,
    day,
    today,
    prefs,
    plannerDay,
    nowMinutesOverride,
    liveActiveSeconds = 0,
  } = input;
  const isToday = day === today;
  const isFuture = day > today;
  const nowMin = Math.max(0, Math.min(1440, nowMinutesOverride ?? colomboMinutesNow()));
  const routineWin = studyWindowForDay(day, prefs);
  let winStart = plannerDay?.startMinute ?? routineWin.start;
  let winEnd = plannerDay?.endMinute ?? routineWin.end;
  if (winEnd <= winStart) {
    winStart = routineWin.start;
    winEnd = routineWin.end;
  }

  const targetMins = plannerDay?.focusBudgetMinutes ?? prefs.dailyTargetMinutes;
  const targetHours = Math.max(0, targetMins / 60);

  const indSessions = sessions.filter(
    (s) =>
      s.track === "al-2028" &&
      (s.classification ?? "independent-study") === "independent-study",
  );

  // Index sessions by Colombo day (<= today so future sessions never distort Best/Avg).
  const byDay = new Map<string, Item<"session">[]>();
  const dailySecs = new Map<string, number>();
  for (const s of indSessions) {
    const startMs = Date.parse(s.started);
    const endMs = Date.parse(s.ended);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs)
      continue;
    const sDay = dayKey(new Date(startMs));
    const eDay = dayKey(new Date(endMs - 1));
    for (let d = sDay; d <= eDay && d <= today; d = shiftDay(d, 1)) {
      const list = byDay.get(d);
      if (list) list.push(s);
      else byDay.set(d, [s]);
    }
  }

  for (const [d, list] of byDay) {
    const start = dayStartMs(d);
    const sum = creditedSessions(list, start, start + 86400000).reduce(
      (acc, c) => acc + c.seconds,
      0,
    );
    if (sum >= 1) dailySecs.set(d, sum);
  }

  // Keep Best day invariant across day selection (true peak <= today; latest date breaks ties).
  // Exclude incomplete `today` from Average day when completed active days exist.
  const allActiveDays = [...dailySecs.keys()];
  const completedDays = allActiveDays.filter((d) => d !== today);
  const avgDays = completedDays.length ? completedDays : allActiveDays;

  let bestDayHours: number | null = null;
  let bestDayDate: string | null = null;
  for (const d of allActiveDays) {
    const hrs = (dailySecs.get(d) ?? 0) / 3600;
    if (
      bestDayHours === null ||
      hrs > bestDayHours ||
      (hrs === bestDayHours && (bestDayDate === null || d > bestDayDate))
    ) {
      bestDayHours = hrs;
      bestDayDate = d;
    }
  }

  const activeDayCount = avgDays.length;
  const avgDayHours = activeDayCount
    ? round2(
        avgDays.reduce((sum, d) => sum + (dailySecs.get(d) ?? 0), 0) /
          activeDayCount /
          3600,
      )
    : null;
  if (bestDayHours !== null) bestDayHours = round2(bestDayHours);

  const expandForDay = (targetDay: string) => {
    const ds = dayStartMs(targetDay);
    const de = ds + 86400000;
    for (const s of byDay.get(targetDay) ?? []) {
      const sMin = Math.max(0, Math.min(1440, Math.floor((Math.max(Date.parse(s.started), ds) - ds) / 60000)));
      const eMin = Math.max(0, Math.min(1440, Math.floor((Math.min(Date.parse(s.ended), de) - ds) / 60000)));
      if (sMin < winStart) winStart = sMin;
      if (eMin > winEnd) winEnd = eMin;
    }
  };
  expandForDay(day);
  if (bestDayDate && bestDayDate !== day) expandForDay(bestDayDate);
  if (isToday) {
    if (nowMin < winStart) winStart = nowMin;
    if (nowMin > winEnd) winEnd = nowMin;
  }

  winStart = Math.floor(winStart / 30) * 30;
  winEnd = Math.min(1440, Math.max(winStart + 60, Math.ceil(winEnd / 30) * 30));
  if (winEnd > 1440) {
    winEnd = 1440;
    winStart = Math.max(0, winEnd - 60);
  }

  const step = winEnd - winStart > 720 ? 60 : 30;
  const ticks: number[] = [];
  for (let m = winStart; m <= winEnd; m += step) ticks.push(m);
  if (ticks[ticks.length - 1] !== winEnd) ticks.push(winEnd);

  let nowIndex = isFuture ? 0 : ticks.length - 1;
  if (isToday) {
    let bestDist = Infinity;
    ticks.forEach((t, i) => {
      const dist = Math.abs(t - nowMin);
      if (dist < bestDist) {
        bestDist = dist;
        nowIndex = i;
      }
    });
  }

  const ds = dayStartMs(day);
  const de = ds + 86400000;
  const dayList = byDay.get(day) ?? [];
  const bestStart = bestDayDate ? dayStartMs(bestDayDate) : 0;
  const bestList = bestDayDate ? (byDay.get(bestDayDate) ?? []) : [];

  const points: PacePoint[] = ticks.map((minute) => ({
    label: formatMin(minute),
    minute,
    actual: null,
    projected: null,
    needed: null,
    best: bestDayDate
      ? round2(
          creditedSessions(bestList, bestStart, bestStart + minute * 60000).reduce(
            (s, c) => s + c.seconds,
            0,
          ) / 3600,
        )
      : null,
    avg: avgDays.length
      ? round2(
          avgDays.reduce((acc, d) => {
            const start = dayStartMs(d);
            return (
              acc +
              creditedSessions(
                byDay.get(d) ?? [],
                start,
                start + minute * 60000,
              ).reduce((s, c) => s + c.seconds, 0)
            );
          }, 0) /
            avgDays.length /
            3600,
        )
      : null,
  }));

  let actualSoFarHours = 0;
  if (!isFuture) {
    const cutoff = isToday ? ds + nowMin * 60000 : de;
    const liveExtra = isToday && liveActiveSeconds > 0 ? liveActiveSeconds / 3600 : 0;
    actualSoFarHours = round2(
      creditedSessions(dayList, ds, cutoff).reduce((s, c) => s + c.seconds, 0) /
        3600 +
        liveExtra,
    );
    for (let i = 0; i <= nowIndex; i++) {
      const cMs = isToday && i === nowIndex ? cutoff : ds + ticks[i] * 60000;
      const base =
        creditedSessions(dayList, ds, cMs).reduce((s, c) => s + c.seconds, 0) / 3600;
      points[i].actual = round2(isToday && i === nowIndex ? base + liveExtra : base);
    }
  }

  let currentPaceMinPerHr: number | null = null;
  let neededPaceMinPerHr: number | null = null;
  let projectedEndHours: number | null = null;
  let statusLabel: string;

  if (isFuture) {
    statusLabel = "Upcoming day";
    if (targetHours > 0) {
      const span = Math.max(1, winEnd - winStart);
      for (const p of points) {
        p.needed = round2((targetHours * (p.minute - winStart)) / span);
      }
      neededPaceMinPerHr = round2((targetHours * 60) / (span / 60));
    }
  } else if (!isToday) {
    statusLabel =
      targetHours > 0
        ? actualSoFarHours >= targetHours
          ? "Target hit"
          : "Completed"
        : actualSoFarHours > 0
          ? "Logged"
          : "No study logged";
  } else {
    const elapsedHrs = Math.max(0, nowMin - winStart) / 60;
    const remainingHrs = Math.max(0, winEnd - nowMin) / 60;
    if (elapsedHrs >= 10 / 60 && actualSoFarHours > 0) {
      const pace = actualSoFarHours / elapsedHrs;
      currentPaceMinPerHr = round2(pace * 60);
      projectedEndHours = round2(actualSoFarHours + pace * remainingHrs);
      for (let i = nowIndex; i < points.length; i++) {
        const dt = i === nowIndex ? 0 : Math.max(0, (ticks[i] - nowMin) / 60);
        points[i].projected = round2(Math.max(actualSoFarHours, actualSoFarHours + pace * dt));
      }
    }
    if (targetHours > 0) {
      if (actualSoFarHours >= targetHours) {
        neededPaceMinPerHr = 0;
        for (let i = nowIndex; i < points.length; i++) points[i].needed = round2(targetHours);
        statusLabel = "Target hit";
      } else if (remainingHrs > 0) {
        const gap = targetHours - actualSoFarHours;
        neededPaceMinPerHr = round2((gap / remainingHrs) * 60);
        for (let i = nowIndex; i < points.length; i++) {
          const dt = i === nowIndex ? 0 : Math.max(0, (ticks[i] - nowMin) / 60);
          points[i].needed = round2(
            actualSoFarHours + gap * Math.min(1, dt / remainingHrs),
          );
        }
        statusLabel =
          actualSoFarHours <= 0
            ? "Not started yet"
            : projectedEndHours !== null && projectedEndHours >= targetHours
              ? "On pace"
              : "Behind pace";
      } else {
        statusLabel = "Window ended";
      }
    } else {
      statusLabel = actualSoFarHours > 0 ? "No target set" : "Not started yet";
    }
  }

  return {
    day,
    isToday,
    isFuture,
    points,
    nowLabel: isToday ? points[nowIndex]?.label ?? null : null,
    actualSoFarHours,
    targetHours: round2(targetHours),
    bestDayHours,
    bestDayDate,
    avgDayHours,
    activeDayCount,
    projectedEndHours,
    currentPaceMinPerHr,
    neededPaceMinPerHr,
    windowStartMinute: winStart,
    windowEndMinute: winEnd,
    statusLabel,
  };
}

/**
 * Computes Personal Stats strip (streak, target hit, focus purity, adherence)
 * and stacked academic time breakdown over `[from, to]`.
 */
export function computeJournalRangeStats(input: {
  items: Item[];
  from: string;
  to: string;
  today: string;
  prefs: Preferences;
  matchesSubject: (subjectId?: string) => boolean;
}): JournalRangeStats {
  const { items, from, to, today, prefs, matchesSubject } = input;
  const sessions = itemsOf(items, "session").filter(
    (s) => s.track === "al-2028" && matchesSubject(s.subject),
  );
  const credits = occurrenceStudyCredits(items).filter((c) =>
    matchesSubject(c.subject),
  );
  const plannerByDate = new Map(
    itemsOf(items, "plannerDay").map((p) => [p.date, p]),
  );
  const plans = agendaForRange(items, from, to, today);

  // All-time daily independent seconds for honest streaks.
  const allDays = new Map<string, number>();
  for (const s of sessions) {
    if ((s.classification ?? "independent-study") !== "independent-study")
      continue;
    const startMs = Date.parse(s.started);
    const endMs = Date.parse(s.ended);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs)
      continue;
    const sDay = dayKey(new Date(startMs));
    const eDay = dayKey(new Date(endMs - 1));
    for (let d = sDay; d <= eDay && d <= today; d = shiftDay(d, 1)) {
      const ds = dayStartMs(d);
      const sec = creditedSessions([s], ds, ds + 86400000).reduce(
        (sum, c) => sum + c.seconds,
        0,
      );
      if (sec > 0) allDays.set(d, (allDays.get(d) ?? 0) + sec);
    }
  }
  const activeSorted = [...allDays.entries()]
    .filter(([, sec]) => sec >= 60)
    .map(([d]) => d)
    .sort();
  let bestStreakDays = 0;
  let run = 0;
  let prevDay: string | null = null;
  for (const d of activeSorted) {
    run = prevDay && shiftDay(prevDay, 1) === d ? run + 1 : 1;
    if (run > bestStreakDays) bestStreakDays = run;
    prevDay = d;
  }
  let currentStreakDays = 0;
  let cursor = (allDays.get(today) ?? 0) >= 60 ? today : shiftDay(today, -1);
  while ((allDays.get(cursor) ?? 0) >= 60) {
    currentStreakDays++;
    cursor = shiftDay(cursor, -1);
  }

  let targetHitDays = 0;
  let eligibleTargetDays = 0;
  let totalPlannedHours = 0;
  let totalIndependentHours = 0;
  let totalFormalClassHours = 0;
  let totalSupervisedPaperHours = 0;
  let activeSecs = 0;
  let pausedSecs = 0;
  const breakdown: JournalRangeStats["breakdown"] = [];

  for (let d = from; d <= to; d = shiftDay(d, 1)) {
    const ds = dayStartMs(d);
    const de = ds + 86400000;
    let ind = 0;
    let formal = 0;
    let paper = 0;
    for (const c of creditedSessions(sessions, ds, de)) {
      if (c.classification === "independent-study") ind += c.seconds / 3600;
      else if (c.classification === "formal-class") formal += c.seconds / 3600;
      else if (c.classification === "supervised-paper")
        paper += c.seconds / 3600;
    }
    for (const c of credits) {
      if (c.date !== d) continue;
      if (c.classification === "independent-study") ind += c.seconds / 3600;
      else if (c.classification === "formal-class") formal += c.seconds / 3600;
      else if (c.classification === "supervised-paper")
        paper += c.seconds / 3600;
    }
    totalIndependentHours += ind;
    totalFormalClassHours += formal;
    totalSupervisedPaperHours += paper;
    breakdown.push({
      date: d,
      independent: round2(ind),
      formal: round2(formal),
      paper: round2(paper),
    });

    if (d <= today) {
      const targetMins =
        plannerByDate.get(d)?.focusBudgetMinutes ?? prefs.dailyTargetMinutes;
      const isRest = prefs.dayOverrides?.[d] === "rest";
      if (!isRest && targetMins > 0) {
        eligibleTargetDays++;
        if (ind * 60 >= targetMins) targetHitDays++;
      }
    }

    for (const { item, slot, study } of plans.get(d) ?? []) {
      if (
        !study ||
        item.kind === "scheduled" ||
        !slot ||
        (item.subject && !matchesSubject(item.subject))
      )
        continue;
      totalPlannedHours += (slot.end - slot.start) / 60;
    }
  }

  for (const s of sessions) {
    if (s.mode === "Manual") continue;
    const d = dayKey(new Date(s.started));
    if (d < from || d > to) continue;
    activeSecs += s.seconds;
    pausedSecs += s.paused;
  }

  const totalActualHours = round2(totalIndependentHours);
  const focusPurityPct =
    activeSecs + pausedSecs > 0
      ? round2((100 * activeSecs) / (activeSecs + pausedSecs))
      : null;
  const adherencePct =
    totalPlannedHours > 0
      ? round2((100 * totalIndependentHours) / totalPlannedHours)
      : null;

  return {
    currentStreakDays,
    bestStreakDays,
    targetHitDays,
    eligibleTargetDays,
    focusPurityPct,
    totalPlannedHours: round2(totalPlannedHours),
    totalActualHours,
    adherencePct,
    totalIndependentHours: round2(totalIndependentHours),
    totalFormalClassHours: round2(totalFormalClassHours),
    totalSupervisedPaperHours: round2(totalSupervisedPaperHours),
    totalAcademicHours: round2(
      totalIndependentHours + totalFormalClassHours + totalSupervisedPaperHours,
    ),
    breakdown,
  };
}
