import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
let env;
const template = readFileSync("firestore.rules", "utf8");
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-studyforge",
    firestore: {
      rules: template
        .replace("STUDYFORGE_NADULA_UID_REQUIRED", "owner-test")
        .replace("STUDYFORGE_HESARA_UID_REQUIRED", "second-test"),
    },
  });
});
after(async () => {
  await env?.cleanup();
});
const value = {
  id: "sample",
  created: "2000-01-01T00:00:00Z",
  track: "al-2028",
  kind: "task",
  title: "Rules test",
};
const target = (db, uid = "owner-test") =>
  doc(db, "users", uid, "records", "sample");
const password = { firebase: { sign_in_provider: "password" } };
test("an owner can save standalone missed attendance before taught scope is known", async () => {
  const owner = env.authenticatedContext("owner-test", password).firestore();
  const other = env.authenticatedContext("second-test", password).firestore();
  const lessonRef = (db) => doc(db, "users", "owner-test", "records", "lesson-unscoped");
  const lesson = {
    id: "lesson-unscoped", created: value.created, kind: "lesson", track: "al-2028",
    subject: "subject-a", date: "2026-12-24", source: "school",
    topicIds: [], caughtUpTopicIds: [], attendance: "missed",
  };
  await assertSucceeds(setDoc(lessonRef(owner), lesson));
  await assertFails(setDoc(lessonRef(other), lesson));
  await assertFails(setDoc(lessonRef(owner), { ...lesson, attendance: "attended" }));
  await assertFails(setDoc(lessonRef(owner), { ...lesson, caughtUpTopicIds: ["topic-a"] }));
  await assertSucceeds(setDoc(lessonRef(owner), { ...lesson, topicIds: ["topic-a"] }));
});
test("each configured owner can access only their own records", async () => {
  for (const [own, other] of [
    ["owner-test", "second-test"],
    ["second-test", "owner-test"],
  ]) {
    const db = env.authenticatedContext(own, password).firestore();
    await assertSucceeds(setDoc(target(db, own), value));
    await assertSucceeds(getDoc(target(db, own)));
    await assertFails(getDoc(target(db, other)));
    await assertFails(setDoc(target(db, other), value));
  }
});
test("relationship versions allow only the configured owner and valid markers", async () => {
  const owner = env.authenticatedContext("owner-test", password).firestore();
  const other = env.authenticatedContext("second-test", password).firestore();
  const path = ["users", "owner-test", "relationshipVersions", "topics-31"];
  const marker = { stamp: "06cc8036-d51c-4dec-8c56-a62ee11a8245" };
  await assertSucceeds(setDoc(doc(owner, ...path), marker));
  await assertSucceeds(getDoc(doc(owner, ...path)));
  await assertFails(getDoc(doc(other, ...path)));
  await assertFails(setDoc(doc(other, ...path), marker));
  await assertFails(setDoc(doc(owner, ...path), { ...marker, extra: true }));
  await assertFails(setDoc(doc(owner, "users", "owner-test", "relationshipVersions", "topics-32"), marker));
});
test("other accounts and anonymous users are denied", async () => {
  for (const db of [
    env.authenticatedContext("other", password).firestore(),
    env
      .authenticatedContext("owner-test", {
        firebase: { sign_in_provider: "google.com" },
      })
      .firestore(),
    env.unauthenticatedContext().firestore(),
  ]) {
    await assertFails(setDoc(target(db), value));
    await assertFails(getDoc(target(db)));
  }
});
test("only valid A/L records can use the new kinds", async () => {
  const db = env.authenticatedContext("owner-test", password).firestore();
  const lesson = {
    ...value,
    kind: "lesson",
    subject: "physics",
    date: "2026-12-13",
    source: "school",
    attendance: "missed",
    topicIds: ["motion"],
    caughtUpTopicIds: [],
  };
  await assertSucceeds(setDoc(target(db), lesson));
  await assertFails(setDoc(target(db), { ...lesson, source: "other" }));
  await assertFails(
    setDoc(target(db), { ...lesson, caughtUpTopicIds: ["waves"] }),
  );
  await assertFails(setDoc(target(db), { ...lesson, track: "ai-olympiads" }));
  await assertFails(setDoc(target(db, "second-test"), lesson));
  const exam = {
    ...value,
    kind: "exam",
    subject: "physics",
    scopeStatus: "confirmed",
    topicIds: ["motion"],
  };
  await assertSucceeds(setDoc(target(db), exam));
  await assertFails(setDoc(target(db), { ...exam, topicIds: [] }));
  const review = {
    ...value,
    kind: "topicReview",
    subject: "physics",
    topic: "motion",
    date: "2026-12-13",
    outcome: "Learned",
    sequence: 1,
    intervalDays: 1,
    after: {
      lastEventId: value.id,
      stage: 0,
      enrolled: "2026-12-13",
      due: "2026-12-14",
    },
  };
  await assertSucceeds(setDoc(target(db), review));
  await assertFails(
    setDoc(target(db), { ...review, after: { ...review.after, stage: 7 } }),
  );
  const preference = {
    ...value,
    kind: "preferences",
    id: "al-preferences",
    dailyTargetMinutes: 0,
    reviewBudgetMinutes: 60,
    reviewEstimateMinutes: 10,
    tuitionEnabled: {},
    intervals: [1, 3, 7, 14, 30, 60, 90],
  };
  const preferenceRef = doc(
    db,
    "users",
    "owner-test",
    "records",
    preference.id,
  );
  await assertSucceeds(setDoc(preferenceRef, preference));
  await assertFails(
    setDoc(preferenceRef, {
      ...preference,
      intervals: [1, 3, 7, 14, 30, 60, 60],
    }),
  );
});
test("planning ranges, owner, fixed IDs and commitments", async () => {
  const db = env.authenticatedContext("owner-test", password).firestore();
  const write = (data) =>
    setDoc(doc(db, "users", "owner-test", "records", data.id), data);
  const task = {
    ...value,
    date: "2026-12-13",
    startMinute: 1430,
    slotMinutes: 10,
  };
  const block = {
    ...value,
    date: task.date,
    kind: "block",
    category: "meal",
    time: "08:05",
    minutes: 30,
  };
  const day = {
    ...value,
    kind: "plannerDay",
    date: task.date,
    id: "planner-day-" + task.date,
    startMinute: 400,
    endMinute: 800,
    focusBudgetMinutes: 300,
    blockMinutes: 60,
    breakMinutes: 5,
  };
  const goal = { ...value, kind: "milestone", date: task.date, topicIds: [] };
  for (const data of [task, block, day, goal])
    await assertSucceeds(write(data));
  for (const data of [
    { ...task, slotMinutes: 11 },
    { ...value, startMinute: 0 },
    { ...value, locked: true },
    { ...block, topic: "abc" },
    { ...block, time: "23:50" },
    { ...day, id: "bad" },
    { ...day, focusBudgetMinutes: 401 },
    { ...goal, topicIds: ["abc"] },
  ])
    await assertFails(write(data));
  await assertFails(setDoc(target(db, "second-test"), task));
  await assertFails(
    setDoc(target(env.unauthenticatedContext().firestore()), block),
  );
});
test("Notebook evidence and target definitions are owner-only and immutable", async () => {
  const owner = env.authenticatedContext("owner-test", password).firestore();
  const other = env.authenticatedContext("second-test", password).firestore();
  const ref = (db, record) => doc(db, "users", "owner-test", "records", record.id);
  const evidence = {
    kind: "learningEvidence", id: "learning-test", track: "al-2028", created: value.created,
    subject: "physics", topicIdentity: "motion", previous: "Learning", resulting: "Practicing", source: "studies",
  };
  const baseline = {
    kind: "learningBaseline", id: "learning-baseline", track: "al-2028", created: value.created,
    ready: ["nie-al-2017/physics/2.1/acceleration"],
  };
  const definition = {
    kind: "academicTarget", id: "target-test-1", target: "test", track: "al-2028", title: "Review physics",
    created: value.created, start: "2026-12-24", deadline: "2027-02-15",
    subjectScope: "physics", curriculumScope: "t1", curriculumVersion: "nie-al-2017", weightVersion: "nie-2017-periods-1",
    scope: [{ key: "nie-al-2017/physics/2.1/acceleration", periods: 2, subject: "physics" }],
    coverage: 100, rounds: 1, baselinePeriods: 0, learningHours: .75, revisionHours: .25, buffer: 10,
    observationDays: 28, overrides: false, archived: false,
  };
  for (const record of [evidence, baseline, definition]) {
    await assertSucceeds(setDoc(ref(owner, record), record));
    await assertSucceeds(getDoc(ref(owner, record)));
    await assertFails(getDoc(ref(other, record)));
    await assertFails(setDoc(ref(other, record), record));
    await assertFails(setDoc(ref(owner, record), { ...record, created: "2026-12-24T00:00:00Z" }));
  }
  await assertFails(setDoc(ref(owner, { id: "target-invalid" }), { ...definition, id: "target-invalid", rounds: 100 }));
});

test("unconfigured rules deny even the placeholder account", async () => {
  const unconfigured = await initializeTestEnvironment({
    projectId: "demo-studyforge",
    firestore: { rules: template },
  });
  try {
    const db = unconfigured
      .authenticatedContext("STUDYFORGE_NADULA_UID_REQUIRED", password)
      .firestore();
    await assertFails(
      setDoc(target(db, "STUDYFORGE_NADULA_UID_REQUIRED"), value),
    );
    await assertFails(getDoc(target(db, "STUDYFORGE_NADULA_UID_REQUIRED")));
  } finally {
    await unconfigured.cleanup();
  }
});
