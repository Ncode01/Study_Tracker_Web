import { test, expect, vi } from "vitest";
import { NoteSession, type Draft } from "../src/note-drafts";
import { defaultSubjects } from "../src/domain";
const subject = defaultSubjects()[0];
const draft: Draft = {
  note: "First",
  reference: "",
  minutes: "",
  baseline: {
    ...subject,
    kind: "topic",
    subject: subject.id,
    id: "vectors",
    order: 0,
    status: "Not started",
    mastery: "Untested",
    difficulty: "Medium",
  },
};

test("saving a previous generation keeps newer text and advances its baseline", async () => {
  const session = new NoteSession("note-1");
  session.change(draft);
  let finish!: () => void;
  const sent = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const writing = session.flush(sent);
  session.change({ ...draft, note: "Second" });
  await session.flush(sent);
  expect(sent).toHaveBeenCalledOnce();
  finish();
  await writing;
  expect(session.read().draft).toMatchObject({
    note: "Second",
    baseline: { studyNote: "First" },
  });
  await session.flush(async () => {});
  expect(session.read().saved).toBe(true);
});
test("failed saves retain the exact draft for conflict recovery", async () => {
  const session = new NoteSession("note-2");
  session.change(draft);
  await session.flush(async () => {
    throw Error("Changed remotely");
  });
  expect(session.read()).toMatchObject({
    draft,
    error: "Changed remotely",
    busy: false,
  });
  session.discard();
});
