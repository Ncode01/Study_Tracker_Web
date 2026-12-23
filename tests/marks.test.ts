import { expect, test, vi } from "vitest";
import {
  MarkQueue,
  learningChange,
  quickChange,
  scopeChange,
  projection,
  matchesMark,
  applied,
  type MarkWrite,
} from "../src/marks";
import { defaultSubjects, type Item } from "../src/domain";
import { TopicIndex } from "../src/al";
import { quickLesson, type Topic } from "../src/syllabus-view";

const base = defaultSubjects()[0];
const topics: Topic[] = Array.from({ length: 6 }, (_, i) => ({
  ...base,
  kind: "topic",
  id: "t" + i,
  subject: base.id,
  order: i,
  status: "Not started",
  mastery: "Untested",
  difficulty: "Medium",
}));
const exam: Item<"exam"> = {
  ...base,
  kind: "exam",
  id: "e",
  subject: base.id,
  topicIds: ["t0"],
  scopeStatus: "tentative",
  notes: "Keep",
  series: "A",
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
function setup() {
  const sent: MarkWrite[] = [],
    done: (() => void)[] = [];
  const queue = new MarkQueue("student", async (w) => {
    sent.push(w);
    await new Promise<void>((r) => done.push(r));
  });
  queue.update(topics, true);
  return { queue, sent, done };
}
test("agenda writes are single-flight, project optimistically, and release before listener acknowledgement", async () => {
  const { queue, sent, done } = setup();
  for (const t of topics) queue.enqueue(learningChange([t], "Confident"));
  expect(projection(queue.snapshot()).learning.size).toBe(6);
  await flush();
  expect(sent).toHaveLength(1);
  expect(queue.snapshot()).toHaveLength(6);
  done[0]();
  await flush();
  expect(queue.snapshot()[0].state).toBe("reconciling");
  expect(sent).toHaveLength(2);
  expect(projection(queue.snapshot()).learning.size).toBe(6);
  done[1]();
  await flush();
  queue.update([...topics, ...sent.slice(0, 2).flatMap((write) => write.after)], true);
  await flush();
  expect(sent).toHaveLength(3);
  for (let i = 2; i < topics.length; i++) {
    done[i]();
    await flush();
    queue.update([
      ...topics,
      ...sent.slice(0, i + 1).flatMap((write) => write.after),
    ], true);
    await flush();
  }
  expect(queue.snapshot()).toHaveLength(0);
});
test("a listener-first snapshot waits for the accepted transaction before settling", async () => {
  const { queue, sent, done } = setup();
  queue.enqueue(learningChange([topics[0]], "Confident"));
  await flush();

  queue.update([...topics, ...sent[0].after], true);
  expect(queue.snapshot()).toHaveLength(1);
  expect(queue.snapshot()[0].state).toBe("writing");

  done[0]();
  await flush();
  expect(queue.snapshot()).toHaveLength(0);
  expect(queue.undoable?.topics).toEqual([topics[0]]);
});
test("an unconfirmed snapshot cannot settle an accepted write", async () => {
  const { queue, sent, done } = setup();
  queue.enqueue(learningChange([topics[0]], "Confident"));
  await flush();
  done[0]();
  await flush();
  expect(queue.snapshot()[0].state).toBe("reconciling");

  queue.update([...topics, ...sent[0].after], true, false);
  expect(queue.snapshot()).toHaveLength(1);
  expect(queue.snapshot()[0].state).toBe("reconciling");

  queue.update([...topics, ...sent[0].after], true, true);
  expect(queue.snapshot()).toHaveLength(0);
});
test("same-exam changes serialize and compose, retaining metadata and the acknowledged baseline", async () => {
  const { queue, sent, done } = setup(),
    tree = new TopicIndex(topics);
  let current = exam;
  for (const t of topics.slice(1, 4)) {
    queue.enqueue(scopeChange(current, [t], true, tree));
    current = projection(queue.snapshot()).exams.get(exam.id)!;
  }
  await flush();
  expect(sent).toHaveLength(1);
  expect(current.topicIds).toEqual(["t0", "t1", "t2", "t3"]);
  expect(current.notes).toBe("Keep");
  done[0]();
  await flush();
  expect(sent).toHaveLength(1);
  queue.update(sent[0].after, true);
  await flush();
  expect(sent[1].before).toEqual(sent[0].after);
  expect(sent[1].after).toEqual([current]);
  queue.update([current], true);
  done[1]();
  await flush();
  expect(queue.snapshot()).toHaveLength(0);
});
test("rapid quick on/off/on never regenerates or sends a second observation", async () => {
  const { queue, sent, done } = setup();
  const t = topics[0],
    one = quickChange([t], "school", []);
  if (one.kind !== "coverage") throw Error();
  queue.enqueue(one);
  queue.enqueue(quickChange([t], "school", [], one.lessons));
  queue.enqueue(quickChange([t], "school", []));
  await one.lessons;
  await flush();
  expect(sent).toHaveLength(1);
  queue.update(sent[0].after, true);
  done[0]();
  await flush();
  expect(queue.snapshot()).toHaveLength(0);
});
test("lost response holds immutable coverage, including the suffix, through disconnect and retry", async () => {
  const t = topics[0],
    historical = {
      ...(await quickLesson(t, "school", "2026-01-02")),
      quickCoverage: undefined,
      topicIds: ["t1"],
    };
  const commit = vi
    .fn<(w: MarkWrite) => Promise<void>>()
    .mockRejectedValueOnce(Error("lost"))
    .mockResolvedValueOnce();
  const queue = new MarkQueue("student", commit);
  expect(() => queue.enqueue(learningChange([t], "Learning"))).toThrow(
    /Offline/,
  );
  queue.update(topics, true);
  queue.enqueue(quickChange([t], "school", [historical]));
  await vi.waitFor(() => expect(queue.snapshot()[0].state).toBe("failed"));
  const op = queue.snapshot()[0],
    frozen = op.write!;
  expect(frozen.after[0].id).toBe(historical.id + "-1");
  expect(projection(queue.snapshot()).coverage.size).toBe(0);
  queue.update([], false);
  expect(() => queue.retry(op)).toThrow(/Reconnect/);
  queue.update([...topics, ...frozen.after], true);
  queue.retry(op);
  await flush();
  expect(commit.mock.calls[1][0]).toBe(frozen);
  expect(applied(frozen, new Map(frozen.after.map((r) => [r.id, r])))).toBe(
    true,
  );
  expect(queue.snapshot()).toHaveLength(0);
});
test("bulk learning holds overlapping keys, ignores unrelated metadata and rejects external learning", async () => {
  const { queue, sent, done } = setup();
  const batch = learningChange(topics, "Learning");
  if (batch.kind !== "learning") throw Error();
  queue.enqueue(batch, true);
  queue.enqueue(learningChange([batch.after[0]], "Practicing"));
  await flush();
  expect(sent).toHaveLength(1);
  expect(
    matchesMark({ ...topics[0], revisionSeq: 4, studyNote: "kept" }, topics[0]),
  ).toBe(true);
  expect(matchesMark({ ...topics[0], learning: "Confident" }, topics[0])).toBe(
    false,
  );
  queue.update(batch.after, true);
  done[0]();
  await flush();
  expect(sent[1].before).toEqual([batch.after[0]]);
  expect(queue.undoable).toBeUndefined();
  expect(() =>
    queue.enqueue(learningChange(Array(401).fill(topics[0]), "Learning")),
  ).toThrow(/400/);
});
test("bulk undo compares the changed fields with the original result before restoring them", async () => {
  const { queue, sent, done } = setup();
  queue.enqueue(learningChange(topics, "Confident"), true);
  await flush();
  done[0]();
  queue.update(sent[0].after, true);
  await flush();
  queue.undo();
  await flush();
  expect(sent[1].before).toEqual(sent[0].after);
  expect(sent[1].after).toEqual(topics);
});
test("plan completion waits for every confirmed task, including when the listener arrives first", async () => {
  const { queue } = setup();
  const task: Item<"task"> = {
    ...base,
    kind: "task",
    id: "task",
    priority: "Normal",
  };
  const second = { ...task, id: "other-task" };
  const ids = new Set([task.id, second.id]);
  const finished = vi.fn();
  const result = queue.waitForTasks(ids).then(finished);
  queue.update([task], true);
  queue.update([task, second], true, false);
  await flush();
  expect(finished).not.toHaveBeenCalled();
  queue.update([task, second], true);
  await result;
  expect(finished).toHaveBeenCalledOnce();
  await queue.waitForTasks(ids);
});

import {
  attendanceChange,
  catchUpChange,
  mergeCatchUp,
} from "../src/lesson-marks";
const shared: Item<"lesson"> = {
  kind: "lesson",
  id: "shared",
  track: "al-2028",
  source: "school",
  subject: base.id,
  created: base.created,
  date: "2026-01-01",
  topicIds: ["t0", "t1"],
  attendance: "missed",
  caughtUpTopicIds: ["t1"],
  notes: "Original",
};
test("dated marks reject future dates, skip duplicates and preserve shared history", async () => {
  const one = topics.slice(0, 1);
  await expect(
    attendanceChange(one, "school", [], "2999-01-01", "missed", ""),
  ).rejects.toThrow(/earlier/);
  const change = await attendanceChange(
    topics.slice(0, 3),
    "school",
    [shared],
    shared.date,
    "missed",
    "New",
  );
  expect(change.topics).toEqual([topics[2]]);
  expect(change.after[0].topicIds).toEqual(["t2"]);
  const again = await attendanceChange(
    [topics[2]],
    "school",
    [],
    shared.date,
    "missed",
    "",
  );
  expect(change.after[0].id).toBe(again.after[0].id);
  const fixed = await attendanceChange(
    one,
    "school",
    [shared],
    shared.date,
    "attended",
    "Edited",
    shared,
  );
  expect(fixed.before).toEqual([shared]);
  expect(fixed.after[0]).toEqual({ ...shared, topicIds: ["t1"] });
  expect(fixed.after[1]).toMatchObject({
    topicIds: ["t0"],
    caughtUpTopicIds: [],
    attendance: "attended",
    notes: "Edited",
  });
  expect(fixed.after[1].id).not.toBe(shared.id);
});
test("catch-up projects immediately and Undo preserves concurrent notes and other flags", async () => {
  const { queue, sent, done } = setup();
  queue.enqueue(catchUpChange([topics[0]], "school", [shared], true));
  expect(
    projection(queue.snapshot()).lessons.get(shared.id)?.caughtUpTopicIds,
  ).toEqual(["t1", "t0"]);
  await flush();
  const latest = { ...shared, notes: "Changed", caughtUpTopicIds: ["t0"] };
  queue.update([...topics, latest], true);
  done[0]();
  await flush();
  queue.undo();
  await flush();
  const reverse = sent[1];
  expect(mergeCatchUp(latest, reverse.before[0], reverse.after[0])).toEqual({
    ...latest,
    caughtUpTopicIds: [],
  });
  expect(
    mergeCatchUp(
      { ...latest, date: "2026-01-02" },
      reverse.before[0],
      reverse.after[0],
    ),
  ).toBeUndefined();
});
test("a late earlier listener acknowledgement cannot replace the latest Undo", async () => {
  const { queue, sent, done } = setup();
  queue.enqueue(learningChange([topics[0]], "Learning"));
  queue.enqueue(learningChange([topics[1]], "Practicing"));
  await flush();
  expect(sent).toHaveLength(1);
  done[0]();
  await flush();
  expect(sent).toHaveLength(2);
  done[1]();
  await flush();
  queue.update([...topics, ...sent[1].after], true);
  await flush();
  expect(queue.undoable?.topics).toEqual([topics[1]]);
  queue.update([...topics, ...sent[0].after, ...sent[1].after], true);
  await flush();
  expect(queue.undoable?.topics).toEqual([topics[1]]);
});

test("Undo rejects a newer learning edit before projecting the inverse", async () => {
  const { queue, sent, done } = setup();
  queue.enqueue(learningChange([topics[0]], "Learning"));
  await flush();
  queue.update(sent[0].after, true);
  done[0]();
  await flush();
  queue.update(
    [{ ...topics[0], learning: "Practicing", status: "Practicing" }],
    true,
  );
  expect(() => queue.undo()).toThrow(/changed since/);
  expect(queue.snapshot()).toHaveLength(0);
});
test("catch-up never includes a topic resolved by a later lesson", () => {
  const absent = { ...shared, caughtUpTopicIds: [] };
  const change = catchUpChange(
    topics,
    "school",
    [absent],
    true,
    new Map([[absent.id, ["t0"]]]),
  );
  expect(change.topics).toEqual([topics[0]]);
  expect(change.after[0].caughtUpTopicIds).toEqual(["t0"]);
});

test("catch-up uses an independent write lane while same-lesson catch-ups remain blocked", async () => {
  const { queue, sent, done } = setup();
  queue.update([...topics, shared], true);
  queue.enqueue(catchUpChange([topics[0]], "school", [shared], true));
  queue.enqueue(learningChange([topics[0]], "Confident"));
  queue.enqueue(catchUpChange([topics[0]], "school", [shared], true));
  await flush();
  expect(sent.map((write) => write.kind).sort()).toEqual(["catchUp", "learning"]);
  expect(queue.snapshot()).toHaveLength(3);
  expect(queue.snapshot()[2].state).toBe("queued");

  done[0]();
  done[1]();
  await flush();
  queue.update([
    ...topics,
    ...sent[0].after,
    ...sent[1].after,
  ], true);
  await flush();
  expect(sent).toHaveLength(3);
  expect(sent[2].kind).toBe("catchUp");
  done[2]();
  await flush();
  queue.update([...topics, ...sent[2].after], true);
  await flush();
  expect(queue.snapshot()).toHaveLength(0);
});

test("independent catch-up writes still respect the three-write global bound", async () => {
  const { queue, sent, done } = setup();
  const lessons = topics.slice(0, 4).map((topic, index) => ({
    ...shared,
    id: "independent-lesson-" + index,
    topicIds: [topic.id],
    caughtUpTopicIds: [],
  }));
  queue.update([...topics, ...lessons], true);
  for (let i = 0; i < lessons.length; i++)
    queue.enqueue(catchUpChange([topics[i]], "school", [lessons[i]], true));
  await flush();
  expect(sent).toHaveLength(3);
  expect(queue.snapshot()[3].state).toBe("queued");
  for (let i = 0; i < 3; i++) done[i]();
  await flush();
  queue.update([...topics, ...sent.flatMap((write) => write.after)], true);
  await flush();
  expect(sent).toHaveLength(4);
  done[3]();
  await flush();
  queue.update([...topics, ...sent.flatMap((write) => write.after)], true);
  expect(queue.snapshot()).toHaveLength(0);
});

test("a failed agenda write releases its lane for an unrelated queued domain", async () => {
  let resolveSecond!: () => void;
  const commit = vi.fn<(write: MarkWrite) => Promise<void>>()
    .mockRejectedValueOnce(Error("conflict"))
    .mockImplementationOnce(() => new Promise<void>((resolve) => { resolveSecond = resolve; }));
  const queue = new MarkQueue("student", commit);
  queue.update(topics, true);
  queue.enqueue(learningChange([topics[0]], "Learning"));
  queue.enqueue(learningChange([topics[1]], "Practicing"));
  await vi.waitFor(() => expect(queue.snapshot()[0].state).toBe("failed"));
  expect(commit).toHaveBeenCalledTimes(2);
  expect(queue.snapshot()[1].state).toBe("writing");
  resolveSecond();
  await flush();
  queue.update([...topics, ...commit.mock.calls[1][0].after], true);
  expect(queue.snapshot()).toHaveLength(1);
  expect(queue.snapshot()[0].state).toBe("failed");
});
