import { expect, test, vi } from "vitest";
import { SnapshotCache } from "../src/store";
import { defaultSubjects } from "../src/domain";
test("subscription cache handles metadata, invalid IDs, corrections, removals and reset", () => {
  const cache = new SnapshotCache();
  const [a, b] = defaultSubjects();
  const change = (id: string, value: unknown, type = "modified") => ({
    type,
    doc: { id, data: vi.fn(() => value) },
  });
  const first = cache.apply([
    change(b.id, b, "added"),
    change(a.id, a, "added"),
  ]);
  expect(first.records).toEqual([a, b]);
  expect(cache.apply([])).toBe(first);
  expect(cache.apply([change(a.id, a)])).toBe(first);
  const bad = cache.apply([change(a.id, b)]);
  expect(bad.records[0]).toBe(first.records[1]);
  expect(bad.invalid).toEqual([{ id: a.id, data: b }]);
  expect(cache.apply([change(a.id, {})]).invalid[0].data).toEqual({});
  expect(cache.apply([change(a.id, a)])).toEqual(first);
  const removed = change(a.id, null, "removed");
  expect(cache.apply([removed]).records).toEqual([b]);
  expect(removed.doc.data).not.toHaveBeenCalled();
  expect(new SnapshotCache().apply([])).toEqual({ records: [], invalid: [] });
});
test("activity metadata remains unchanged in cached repository snapshots", () => {
  const cache = new SnapshotCache();
  const [subject] = defaultSubjects();
  const task = {
    kind: "task" as const,
    id: "activity-task",
    created: "2026-01-01T00:00:00.000Z",
    track: "al-2028" as const,
    title: "Practice",
    priority: "Normal" as const,
    subject: subject.id,
    topic: "motion",
    topicIds: ["motion", "waves"],
    activityType: "question-practice" as const,
  };
  const snapshot = cache.apply([{ type: "added", doc: { id: task.id, data: () => task } }]);
  expect(snapshot.records).toEqual([task]);
  expect(JSON.parse(JSON.stringify(snapshot.records[0]))).toEqual(task);
});
