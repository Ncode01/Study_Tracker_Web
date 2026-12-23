import { mergeCatchUp, type LessonChange } from "./lesson-marks";
import {
  learningStatus,
  orderedTopicIds,
  type Source,
  type TopicIndex,
} from "./al";
import { dayKey } from "./calculations";
import { makeBase, type Item } from "./domain";
import { quickLesson, isQuick, type Topic } from "./syllabus-view";
import { equal } from "./equal";

export type Learning = NonNullable<Topic["learning"]>;
type Lesson = Item<"lesson">;
type Exam = Item<"exam">;
type Change =
  | LessonChange
  | { kind: "learning"; before: Topic[]; after: Topic[] }
  | { kind: "exam"; before: Exam; after: Exam }
  | {
      kind: "coverage";
      source: Source;
      add: boolean;
      lessons: Promise<Lesson[]>;
    };
export type Intent = Change & { topics: Topic[] };
export type MarkWrite = {
  topics: Topic[];
  before: Item[];
  after: Item[];
  kind: Change["kind"];
};
export type Operation = {
  id: string;
  uid: string;
  created: string;
  keys: string[];
  intent: Intent;
  state: "queued" | "writing" | "reconciling" | "failed";
  error?: string;
  write?: MarkWrite;
  accepted?: boolean;
  bulk: boolean;
  undo?: boolean;
};
export function learningChange(topics: Topic[], learning: Learning): Intent {
  return {
    kind: "learning",
    topics,
    before: topics,
    after: topics.map((t) => ({
      ...t,
      learning,
      status: learningStatus(learning),
    })),
  };
}
export function scopeChange(
  before: Exam,
  topics: Topic[],
  add: boolean,
  index: TopicIndex,
  certainty?: Exam["scopeStatus"],
): Intent {
  const ids = new Set(topics.map((t) => t.id));
  const topicIds = add
    ? orderedTopicIds(before.subject, index, [...before.topicIds, ...ids])
    : before.topicIds.filter((id) => !ids.has(id));
  if (topicIds.length > 500)
    throw Error("An exam can contain at most 500 topics. Choose fewer topics.");
  const scopeStatus = topicIds.length
    ? certainty || before.scopeStatus
    : "unknown";
  if (topicIds.length && scopeStatus === "unknown")
    throw Error("Choose scope certainty first.");
  return {
    kind: "exam",
    topics,
    before,
    after: { ...before, topicIds, scopeStatus },
  };
}
export function quickChange(
  topics: Topic[],
  source: Source,
  records: Item[],
  remove?: Promise<Lesson[]>,
): Intent {
  const date = dayKey(),
    created = new Date().toISOString();
  const taken = new Map(records.map((i) => [i.id, i]));
  const lessons =
    remove ??
    Promise.all(
      topics.map(async (topic) => {
        const lesson = await quickLesson(topic, source, date);
        const base = lesson.id;
        for (let i = 1; taken.has(lesson.id); i++) {
          // Reuse the same key after a queued reversal. The transaction
          // still requires the key to be empty or the exact intended lesson.
          const existing = taken.get(lesson.id);
          if (
            existing?.kind === "lesson" &&
            isQuick(existing) &&
            existing.source === source &&
            existing.topicIds[0] === topic.id
          )
            break;
          lesson.id = base + "-" + i;
        }
        return { ...lesson, created };
      }),
    );
  // A queued request can wait behind a failed request before preparation.
  void lessons.catch(() => {});
  return { kind: "coverage", topics, source, add: !remove, lessons };
}
async function prepare(intent: Intent): Promise<MarkWrite> {
  const { kind, topics } = intent;
  if (kind === "coverage") {
    const records = await intent.lessons;
    if (
      records.length !== topics.length ||
      records.some(
        (r, i) =>
          !isQuick(r) ||
          r.source !== intent.source ||
          r.topicIds[0] !== topics[i].id ||
          r.subject !== topics[i].subject,
      )
    )
      throw Error("Lesson history changed. Review the lesson first.");
    return {
      kind,
      topics,
      before: intent.add ? [] : records,
      after: intent.add ? records : [],
    };
  }
  if (kind === "exam")
    return { kind, topics, before: [intent.before], after: [intent.after] };
  return { kind, topics, before: intent.before, after: intent.after };
}
export function matchesMark(a: Item | undefined, b: Item | undefined) {
  if (a?.kind === "topic" && b?.kind === "topic")
    return a.id === b.id && a.learning === b.learning && a.status === b.status;
  return equal(a, b);
}
export function applied(write: MarkWrite, records: Map<string, Item>) {
  if (write.kind === "catchUp")
    return write.after.every((a, n) => {
      const live = records.get(a.id);
      return (
        !!live &&
        equal(
          live,
          mergeCatchUp(
            live,
            write.before[n],
            a,
            live.kind === "lesson" && live.occurrence
              ? records.get(live.occurrence)
              : undefined,
          ),
        )
      );
    });
  return write.after.length
    ? write.after.every((item) => matchesMark(records.get(item.id), item))
    : write.before.every((item) => !records.has(item.id));
}
function domains(i: Intent) {
  if (i.kind === "exam") return ["exam:" + i.before.id];
  const keys = i.topics.map(
    (t) => (i.kind === "learning" ? "me" : i.source) + ":" + t.id,
  );
  if (i.kind === "attendance" || i.kind === "catchUp")
    for (const l of i.after) keys.push("lesson:" + l.id);
  return keys;
}
function inverse(i: Intent): Intent | undefined {
  switch (i.kind) {
    case "attendance":
      return;
    case "coverage":
      return { ...i, add: !i.add };
    case "learning":
      return { ...i, before: i.after, after: i.before };
    case "exam":
      return { ...i, before: i.after, after: i.before };
    case "catchUp":
      return { ...i, before: i.after, after: i.before };
  }
}
export function projection(ops: Operation[]) {
  const lessons = new Map<string, Lesson>(),
    lessonKeys = new Set<string>();
  const learning = new Map<string, Topic>(),
    coverage = new Map<string, Intent & { kind: "coverage" }>(),
    exams = new Map<string, Exam>(),
    flags = new Set<string>();
  const blocked = new Set<string>();
  for (const { intent: i, state, keys } of ops) {
    if (state === "failed" || keys.some((k) => blocked.has(k))) {
      keys.forEach((k) => blocked.add(k));
      continue;
    }
    if (i.kind === "learning") i.after.forEach((t) => learning.set(t.id, t));
    else if (i.kind === "coverage") keys.forEach((k) => coverage.set(k, i));
    else if (i.kind === "exam") {
      exams.set(i.before.id, i.after);
      i.topics.forEach((t) => flags.add(i.before.id + ":" + t.id));
    } else {
      i.after.forEach((l) => lessons.set(l.id, l));
      keys.forEach((k) => lessonKeys.add(k));
    }
  }
  return { lessons, lessonKeys, learning, coverage, exams, flags };
}

// The queue is owned by one signed-in workspace. No optimistic records enter
// the listener, backup, review scheduler, timer or validation graph.
export class MarkQueue {
  private listeners = new Set<() => void>();
  private ops: Operation[] = [];
  private records = new Map<string, Item>();
  private last?: Item[];
  private online = false;
  private confirmations = new Set<() => void>();
  // Plan creation also uses the workspace listener. The transaction response
  // can precede its snapshot, so don't close the form on an outdated export.
  waitForTasks(ids: ReadonlySet<string>) {
    const ready = () =>
      this.online &&
      [...ids].every((id) => this.records.get(id)?.kind === "task");
    if (ready()) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const check = () => {
        if (!ready()) return;
        this.confirmations.delete(check);
        clearTimeout(limit);
        resolve();
      };
      const limit = setTimeout(() => {
        this.confirmations.delete(check);
        reject(
          Error(
            "The server accepted the plan. Check Planner after reconnecting before adding it again.",
          ),
        );
      }, 15000);
      this.confirmations.add(check);
    });
  }
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  undoable?: Intent;
  private undoBaseline?: MarkWrite;
  private latestId?: string;
  constructor(
    readonly uid: string,
    private commit: (write: MarkWrite) => Promise<void>,
  ) {}
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.ops;
  private publish() {
    this.ops = [...this.ops];
    this.listeners.forEach((fn) => fn());
  }
  update(records: Item[], online: boolean, confirmed = true) {
    this.online = online;
    if (!online || !confirmed) return;
    if (records !== this.last) {
      this.records = new Map(records.map((r) => [r.id, r]));
      this.last = records;
    }
    this.confirmations.forEach((check) => check());
    for (const op of [...this.ops])
      if (
        (op.state === "reconciling" ||
          (op.state === "failed" && op.accepted)) &&
        op.write &&
        applied(op.write, this.records)
      )
        this.complete(op);
    this.pump();
  }
  pause() {
    this.online = false;
  }
  enqueue(intent: Intent, bulk = false, undo = false) {
    if (!this.online)
      throw Error("Offline. Reconnect before marking. Nothing was saved.");
    if (!intent.topics.length) return;
    if (intent.kind !== "exam" && intent.topics.length > 400)
      throw Error("Select at most 400 topics for one change.");
    if (
      (intent.kind === "catchUp" || intent.kind === "attendance") &&
      intent.after.length > 400
    )
      throw Error("Select at most 400 records for one change.");
    const keys = domains(intent);
    const previous = [...this.ops]
      .reverse()
      .find((op) => op.keys.some((k) => keys.includes(k)));
    if (
      this.ops.some(
        (o) => o.state === "failed" && o.keys.some((k) => keys.includes(k)),
      )
    )
      throw Error("Resolve the earlier change first.");
    // Only collapse a single unsent change. Preserve the original baseline
    // and never edit an operation that has already reached the repository.
    if (
      previous?.state === "queued" &&
      !previous.write &&
      !previous.bulk &&
      !previous.undo &&
      !undo &&
      !bulk &&
      keys.length === 1 &&
      previous.keys.length === 1
    ) {
      const prior = previous.intent;
      if (
        prior.kind === "coverage" &&
        intent.kind === "coverage" &&
        prior.add !== intent.add
      ) {
        this.ops = this.ops.filter((o) => o !== previous);
        this.publish();
        this.pump();
        return;
      }
      if (prior.kind === "learning" && intent.kind === "learning") {
        this.latestId = previous.id;
        this.undoable = undefined;
        previous.intent = { ...intent, before: prior.before };
        this.publish();
        return;
      }
      if (prior.kind === "exam" && intent.kind === "exam") {
        const all = new Map(
          [...prior.topics, ...intent.topics].map((t) => [t.id, t]),
        );
        this.latestId = previous.id;
        this.undoable = undefined;
        previous.intent = {
          ...intent,
          topics: [...all.values()],
          before: prior.before,
        };
        this.publish();
        return;
      }
    }
    if (this.ops.length >= 64)
      throw Error("64 changes are waiting. Let them sync before marking more.");
    const base = makeBase();
    this.latestId = base.id;
    this.ops.push({
      ...base,
      undo,
      uid: this.uid,
      keys,
      intent,
      state: "queued",
      bulk,
    });
    this.undoable = undefined;
    this.pump();
    this.publish();
  }
  private pump() {
    if (!this.online) return;
    let active = this.ops.filter((o) => o.state === "writing").length;
    let agendaActive = this.ops.filter(
      (o) => o.state === "writing" && o.intent.kind !== "catchUp",
    ).length;
    const held = new Set<string>();
    for (const op of this.ops) {
      const blocked = op.keys.some((k) => held.has(k));
      op.keys.forEach((k) => held.add(k));
      if (blocked || op.state !== "queued" || active >= 3) continue;
      if (op.intent.kind !== "catchUp" && agendaActive >= 1) continue;
      active++;
      if (op.intent.kind !== "catchUp") agendaActive++;
      op.state = "writing";
      void this.execute(op);
    }
  }
  private async execute(op: Operation) {
    try {
      op.write ??= await prepare(op.intent);
      if (!this.online)
        throw Error("Reconnect and retry to check this change.");
      await this.commit(op.write);
      // A delayed confirmed snapshot can still settle an accepted transaction
      // after the listener timeout. Never infer acceptance for rejected writes.
      op.accepted = true;
      op.state = "reconciling";
      if (this.online && applied(op.write, this.records))
        return this.complete(op);
      this.timers.set(
        op.id,
        setTimeout(
          () =>
            this.fail(
              op,
              "The server accepted the change but the latest record differs or has not arrived. Check it before retrying.",
            ),
          15000,
        ),
      );
      this.pump();
      this.publish();
    } catch (e) {
      this.fail(op, e instanceof Error ? e.message : String(e));
    }
  }
  private fail(op: Operation, error: string) {
    this.timers.delete(op.id);
    op.state = "failed";
    op.error = error;
    this.pump();
    this.publish();
  }
  private complete(op: Operation) {
    clearTimeout(this.timers.get(op.id));
    this.timers.delete(op.id);
    this.ops = this.ops.filter((o) => o !== op);
    if (!op.undo && op.id === this.latestId) {
      this.undoable = inverse(op.intent);
      this.undoBaseline = op.write;
    }
    this.pump();
    this.publish();
  }
  dismissUndo() {
    this.undoable = undefined;
    this.publish();
  }
  reapply(op: Operation, intent: Intent) {
    if (!this.online) throw Error("Reconnect before reapplying.");
    if (op.state !== "failed" || !this.ops.includes(op) || op.undo) return;
    this.undoable = undefined;
    const base = makeBase();
    this.latestId = base.id;
    this.ops = this.ops.map((o) =>
      o === op
        ? {
            ...op,
            ...base,
            intent,
            write: undefined,
            accepted: undefined,
            state: "queued",
            error: undefined,
          }
        : o,
    );
    this.pump();
    this.publish();
  }
  retry(op: Operation) {
    if (!this.online) throw Error("Reconnect before retrying.");
    if (op.state !== "failed" || !this.ops.includes(op)) return;
    op.state = "queued";
    op.error = undefined;
    this.pump();
    this.publish();
  }
  discard(op: Operation) {
    if (op.state !== "failed") return;
    // Dependent changes still carry their original transaction preconditions.
    // If they no longer match, require an explicit decision for each one.
    this.ops = this.ops.filter((o) => o !== op);
    this.pump();
    this.publish();
  }
  undo() {
    if (!this.undoable) return;
    if (this.undoBaseline && !applied(this.undoBaseline, this.records))
      throw Error(
        "This mark changed since you saved it. Review the latest record before making a new change.",
      );
    this.enqueue(this.undoable, false, true);
  }
}
