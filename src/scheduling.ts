import type { Item } from "./domain";
import type { ActivityType } from "./domain";
import type { FixedInterval, MinuteInterval } from "./rhythm-contracts";

export function isQualifyingStudyActivity(activityType?: ActivityType): boolean {
  return activityType !== "school" && activityType !== "live-class";
}

export type StudyPlacementRequest = {
  id: string;
  minutes: number;
  order?: number;
  priority?: number;
  maxChunkMinutes?: number;
  indivisible?: boolean;
  splitAcrossIntervals?: boolean;
  budgetExempt?: boolean;
  minimumMinutes?: number;
};
export type StudyPlacement = { id: string; startMinute: number; endMinute: number; minutes: number };
export type StudyPlacementResult = {
  placements: StudyPlacement[];
  unplaced: Array<{ id: string; remainingMinutes: number; reason: "budget" | "capacity" }>;
  breakIntervals: MinuteInterval[];
  remainingBudgetMinutes: number;
};

/** Shared interval/budget policy for non-mutating projections and confirmed replan previews. */
export function allocateStudyIntervals(input: {
  available: MinuteInterval[];
  requests: StudyPlacementRequest[];
  budgetMinutes: number;
  blockMinutes: number;
  breakMinutes: number;
}): StudyPlacementResult {
  const requests = [...input.requests].sort((a, b) => {
    if (a.order !== undefined || b.order !== undefined)
      return (a.order ?? Infinity) - (b.order ?? Infinity) || (a.priority ?? Infinity) - (b.priority ?? Infinity) || a.id.localeCompare(b.id);
    return (a.priority ?? Infinity) - (b.priority ?? Infinity) || a.id.localeCompare(b.id);
  });
  const placements: StudyPlacement[] = [];
  const unplaced: StudyPlacementResult["unplaced"] = [];
  const breakIntervals: MinuteInterval[] = [];
  let budget = Math.max(0, input.budgetMinutes);
  let slotIndex = 0;
  let cursor = input.available[0]?.startMinute ?? 0;
  const addBreak = (minimumWorkMinutes: number) => {
    if (input.breakMinutes <= 0) return true;
    while (slotIndex < input.available.length) {
      const window = input.available[slotIndex]!;
      const naturalRest = Math.max(0, window.startMinute - cursor);
      if (naturalRest >= input.breakMinutes) { cursor = window.startMinute; return true; }
      const start = Math.max(cursor, window.startMinute);
      const end = start + input.breakMinutes;
      if (end + minimumWorkMinutes <= window.endMinute) {
        breakIntervals.push({ startMinute: start, endMinute: end });
        cursor = end;
        return true;
      }
      slotIndex++;
      cursor = input.available[slotIndex]?.startMinute ?? 0;
    }
    return false;
  };
  for (const request of requests) {
    let remaining = request.budgetExempt ? request.minutes : Math.min(request.minutes, budget);
    const budgetLimited = !request.budgetExempt && remaining < request.minutes;
    if (remaining <= 0) {
      unplaced.push({ id: request.id, remainingMinutes: request.minutes, reason: "budget" });
      continue;
    }
    if (request.indivisible) {
      let found = false;
      for (let i = slotIndex; i < input.available.length; i++) {
        const window = input.available[i]!;
        const start = Math.max(cursor, window.startMinute);
        const prior = placements.length > 0;
        const naturalRest = Math.max(0, window.startMinute - cursor);
        const breakTime = prior && naturalRest < input.breakMinutes ? input.breakMinutes : 0;
        const proposedStart = start + breakTime;
        if (proposedStart + remaining <= window.endMinute) {
          if (breakTime) breakIntervals.push({ startMinute: start, endMinute: proposedStart });
          placements.push({ id: request.id, startMinute: proposedStart, endMinute: proposedStart + remaining, minutes: remaining });
          cursor = proposedStart + remaining;
          slotIndex = i;
          found = true;
          if (!request.budgetExempt) budget = Math.max(0, budget - remaining);
          break;
        }
      }
      if (!found) unplaced.push({ id: request.id, remainingMinutes: request.minutes, reason: budgetLimited ? "budget" : "capacity" });
      continue;
    }
    if (placements.length > 0 && placements.at(-1)?.id !== request.id && !addBreak(request.minimumMinutes ?? 1)) {
      unplaced.push({ id: request.id, remainingMinutes: remaining, reason: "capacity" });
      continue;
    }
    const chunkCap = request.maxChunkMinutes ?? input.blockMinutes;
    const canSplit = request.splitAcrossIntervals !== false;
    let taskAllocated = 0;
    while (remaining > 0 && slotIndex < input.available.length) {
      const window = input.available[slotIndex]!;
      cursor = Math.max(cursor, window.startMinute);
      if (taskAllocated > 0 && !addBreak(Math.min(request.minimumMinutes ?? 1, remaining))) break;
      const currentWindow = input.available[slotIndex]!;
      const room = currentWindow.endMinute - cursor;
      if (room <= 0) { slotIndex++; cursor = input.available[slotIndex]?.startMinute ?? 0; continue; }
      const chunk = Math.min(remaining, room, chunkCap);
      if (chunk < (request.minimumMinutes ?? 1)) {
        slotIndex++;
        cursor = input.available[slotIndex]?.startMinute ?? 0;
        continue;
      }
      if (chunk <= 0) break;
      placements.push({ id: request.id, startMinute: cursor, endMinute: cursor + chunk, minutes: chunk });
      remaining -= chunk;
      taskAllocated += chunk;
      cursor += chunk;
      if (!canSplit && remaining > 0) break;
    }
    if (!request.budgetExempt) budget = Math.max(0, budget - taskAllocated);
    if (remaining > 0) unplaced.push({ id: request.id, remainingMinutes: remaining, reason: budgetLimited && (taskAllocated === 0 || budget === 0) ? "budget" : "capacity" });
  }
  return { placements, unplaced, breakIntervals, remainingBudgetMinutes: budget };
}

export type TimedInterval = MinuteInterval;

export function subtractIntervals(windows: MinuteInterval[], busy: MinuteInterval[]) {
  const ordered = windows
    .filter((window) => window.endMinute > window.startMinute)
    .map((window) => ({ ...window }))
    .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  const normalized: MinuteInterval[] = [];
  for (const window of ordered) {
    const previous = normalized.at(-1);
    if (previous && window.startMinute <= previous.endMinute)
      previous.endMinute = Math.max(previous.endMinute, window.endMinute);
    else normalized.push(window);
  }
  let free = normalized;
  for (const block of [...busy].sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute)) {
    free = free.flatMap((slot) => {
      if (block.endMinute <= slot.startMinute || block.startMinute >= slot.endMinute) return [slot];
      const left = block.startMinute > slot.startMinute ? [{ startMinute: slot.startMinute, endMinute: block.startMinute }] : [];
      const right = block.endMinute < slot.endMinute ? [{ startMinute: block.endMinute, endMinute: slot.endMinute }] : [];
      return [...left, ...right];
    });
  }
  return free.filter((slot) => slot.endMinute > slot.startMinute);
}

export function fixedIntervalsForDay(records: Item[], date: string): FixedInterval[] {
  const blocks: FixedInterval[] = records.flatMap((item) => {
    if (item.kind === "block" && item.date === date) {
      const [hours, minutes] = item.time.split(":").map(Number);
      const startMinute = hours * 60 + minutes;
      return [{ id: item.id, kind: "block", title: item.title, startMinute, endMinute: startMinute + item.minutes }];
    }
    return [];
  });
  return blocks.sort((a, b) => a.startMinute - b.startMinute || a.id.localeCompare(b.id));
}

export function remainingMinutes(task: Item<"task">, sessions: Item<"session">[]) {
  if (task.minutes === undefined) return undefined;
  const seconds = new Map(sessions.filter((session) => isQualifyingStudyActivity(session.activityType) && (session.planId === task.id || session.task === task.id)).map((session) => [session.id, session.seconds]));
  return Math.max(0, Math.ceil(task.minutes - [...seconds.values()].reduce((sum, value) => sum + value, 0) / 60));
}

export function totalMinutes(intervals: MinuteInterval[]) {
  return intervals.reduce((sum, interval) => sum + Math.max(0, interval.endMinute - interval.startMinute), 0);
}
