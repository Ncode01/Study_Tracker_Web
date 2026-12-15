import type { Item } from "./domain";
import type { FixedInterval, MinuteInterval } from "./rhythm-contracts";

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
  const seconds = new Map(sessions.filter((session) => session.planId === task.id || session.task === task.id).map((session) => [session.id, session.seconds]));
  return Math.max(0, Math.ceil(task.minutes - [...seconds.values()].reduce((sum, value) => sum + value, 0) / 60));
}

export function totalMinutes(intervals: MinuteInterval[]) {
  return intervals.reduce((sum, interval) => sum + Math.max(0, interval.endMinute - interval.startMinute), 0);
}
