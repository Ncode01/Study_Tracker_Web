import { z } from "zod";
import { dayKey } from "./calculations";
import { makeBase, type Item } from "./domain";
import { isQuick, quickLesson, type Topic } from "./syllabus-view";
import type { Source } from "./al";

export type Lesson = Item<"lesson">;
export type LessonChange = {
  kind: "attendance" | "catchUp";
  topics: Topic[];
  source: Source;
  before: Lesson[];
  after: Lesson[];
};

export function matchingLessons(
  topics: Topic[],
  source: Source,
  date: string,
  lessons: Lesson[],
) {
  const matches = new Map<string, Lesson[]>();
  for (const t of topics) {
    matches.set(
      t.id,
      lessons.filter(
        (l) =>
          l.source === source &&
          l.subject === t.subject &&
          l.date === date &&
          !isQuick(l) &&
          l.topicIds.includes(t.id),
      ),
    );
  }
  return matches;
}

// Corrections split only the selected part off a shared lesson. The original
// record keeps the remaining topics, notes and catch-up flags.
export async function attendanceChange(
  topics: Topic[],
  source: Source,
  lessons: Lesson[],
  date: string,
  attendance: Lesson["attendance"],
  note: string,
  target?: Lesson,
): Promise<LessonChange> {
  if (!z.iso.date().safeParse(date).success || date > dayKey())
    throw Error("Choose today or an earlier lesson date.");
  if (
    target &&
    (target.occurrence ||
      isQuick(target) ||
      target.source !== source ||
      topics.some(
        (t) => t.subject !== target.subject || !target.topicIds.includes(t.id),
      ))
  )
    throw Error("Check the original lesson.");
  const matches = matchingLessons(topics, source, date, lessons);
  const before = new Set<Lesson>(),
    changed: Topic[] = [],
    after: Lesson[] = [];
  for (const t of topics) {
    const found = matches.get(t.id)!;
    if (target ? target.date !== date && found.length : found.length > 1)
      throw Error("Review the matching lessons in lesson history first.");
    const lesson = target ?? found[0];
    if (lesson) {
      if (!target && lesson.attendance === attendance) continue;
      if (lesson.occurrence)
        throw Error(
          "Update this class attendance through its Planner occurrence.",
        );
      before.add(lesson);
    } else {
      // Concurrent overlapping selections address the same topic/day document.
      const key = (await quickLesson(t, source, date)).id.replace(
        "coverage-",
        date + "-",
      );
      let id = key;
      for (let n = 1; lessons.some((l) => l.id === id); n++) id = key + "-" + n;
      after.push({
        ...makeBase(),
        id,
        kind: "lesson",
        track: "al-2028",
        subject: t.subject,
        source,
        date,
        attendance,
        topicIds: [t.id],
        caughtUpTopicIds: [],
        ...(note.trim() && { notes: note.trim() }),
      });
    }
    changed.push(t);
  }
  const ids = new Set(changed.map((t) => t.id));
  for (const l of before) {
    const keep = l.topicIds.filter((id) => !ids.has(id));
    if (keep.length)
      after.push({
        ...l,
        topicIds: keep,
        caughtUpTopicIds: l.caughtUpTopicIds.filter((id) => !ids.has(id)),
      });
    const corrected: Lesson = {
      ...l,
      ...(keep.length && makeBase()),
      date,
      attendance,
      topicIds: l.topicIds.filter((id) => ids.has(id)),
      caughtUpTopicIds:
        attendance === "missed"
          ? l.caughtUpTopicIds.filter((id) => ids.has(id))
          : [],
    };
    const notes = target
      ? note.trim()
      : [l.notes, note.trim()].filter(Boolean).join("\n");
    if (notes.length > 500)
      throw Error(
        "The combined lesson note exceeds 500 characters. Shorten the new note.",
      );
    if (notes) corrected.notes = notes;
    else delete corrected.notes;
    after.push(corrected);
  }
  if (after.length > 400)
    throw Error(
      "This correction needs more than 400 records. Select fewer topics.",
    );
  return {
    kind: "attendance",
    source,
    topics: changed,
    before: [...before],
    after,
  };
}

export function catchUpChange(
  topics: Topic[],
  source: Source,
  lessons: Lesson[],
  done: boolean,
  eligible?: ReadonlyMap<string, string[]>,
): LessonChange {
  const before: Lesson[] = [],
    after: Lesson[] = [],
    changed = new Set<Topic>();
  for (const l of lessons) {
    if (l.source !== source || l.attendance !== "missed")
      throw Error("Review the missed lesson first.");
    const ids = new Set(l.caughtUpTopicIds);
    for (const t of topics) {
      if (
        (eligible && !eligible.get(l.id)?.includes(t.id)) ||
        l.subject !== t.subject ||
        !l.topicIds.includes(t.id) ||
        ids.has(t.id) === done
      )
        continue;
      changed.add(t);
      if (done) ids.add(t.id);
      else ids.delete(t.id);
    }
    if (ids.size !== l.caughtUpTopicIds.length) {
      before.push(l);
      after.push({ ...l, caughtUpTopicIds: [...ids] });
    }
  }
  return { kind: "catchUp", source, topics: [...changed], before, after };
}

// Check and patch only the topic flags this operation actually changed.
export function mergeCatchUp(
  live: Item | undefined,
  before: Item,
  after: Item,
  occurrence?: Item,
): Lesson | undefined {
  if (
    live?.kind !== "lesson" ||
    before.kind !== "lesson" ||
    after.kind !== "lesson" ||
    live.id !== before.id ||
    live.created !== before.created ||
    (live.occurrence
      ? occurrence?.kind !== "occurrence" ||
        occurrence.id !== live.occurrence ||
        occurrence.outcome !== "missed"
      : live.attendance !== "missed") ||
    live.date !== before.date ||
    live.subject !== before.subject ||
    live.source !== before.source
  )
    return;
  const ids = new Set(live.caughtUpTopicIds);
  for (const id of before.topicIds) {
    const done = after.caughtUpTopicIds.includes(id);
    if (before.caughtUpTopicIds.includes(id) === done) continue;
    if (!live.topicIds.includes(id)) return;
    if (done) ids.add(id);
    else ids.delete(id);
  }
  return { ...live, caughtUpTopicIds: [...ids] };
}
