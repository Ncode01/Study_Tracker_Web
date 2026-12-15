import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { renderRules } from "../scripts/deployment-config.mjs";
let env;
const template = readFileSync("firestore.rules", "utf8");
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-studyforge",
    firestore: {
      rules: renderRules(template, "owner-test", "second-test"),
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
const target = (db, uid = "owner-test", id = "sample") =>
  doc(db, "users", uid, "records", id);
const password = { firebase: { sign_in_provider: "password" } };
test("each configured owner can CRUD their records and cannot access the other workspace", async () => {
  const crossAccountExisting = (db, uid) => doc(db, "users", uid, "records", `existing-${uid}`);
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const uid of ["owner-test", "second-test"]) {
      await setDoc(crossAccountExisting(db, uid), { ...value, id: `existing-${uid}` });
    }
  });
  for (const [own, other] of [
    ["owner-test", "second-test"],
    ["second-test", "owner-test"],
  ]) {
    const db = env.authenticatedContext(own, password).firestore();
    await assertSucceeds(setDoc(target(db, own, own), { ...value, id: own }));
    await assertSucceeds(getDoc(target(db, own, own)));
    await assertSucceeds(updateDoc(target(db, own, own), { ...value, id: own, title: "Updated" }));
    const existing = crossAccountExisting(db, other);
    await assertFails(getDoc(existing));
    await assertFails(updateDoc(existing, { ...value, id: `existing-${other}`, title: "Denied" }));
    await assertFails(deleteDoc(existing));
    await assertSucceeds(deleteDoc(target(db, own, own)));
  }
});
test("other accounts and anonymous users are denied", async () => {
  const unconfigured = env.authenticatedContext("other", password).firestore();
  for (const uid of ["owner-test", "second-test", "other"]) {
    await assertFails(setDoc(target(unconfigured, uid), value));
    await assertFails(getDoc(target(unconfigured, uid)));
  }
  for (const db of [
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
test("activity metadata accepts supported types and rejects malformed selections", async () => {
  const db = env.authenticatedContext("owner-test", password).firestore();
  const baseTask = { ...value, kind: "task", subject: "physics", topic: "motion", priority: "Normal" };
  for (const [index, activityType] of ["school", "live-class", "watch-recording", "self-study", "revision", "question-practice", "paper-practice"].entries()) {
    await assertSucceeds(setDoc(target(db, "owner-test", `activity-${index}`), { ...baseTask, id: `activity-${index}`, activityType, topicIds: ["motion"] }));
  }
  for (const [index, invalid] of [
    { topicIds: [] },
    { topicIds: ["motion", "motion"] },
    { topicIds: ["motion"], topic: "waves" },
    { topicIds: ["motion"], subject: undefined, topic: undefined },
    { activityType: "unsupported" },
    { activityType: "school", track: "ai-olympiads" },
  ].entries()) {
    const data = { ...baseTask, ...invalid, id: `invalid-activity-${index}` };
    if (data.subject === undefined) delete data.subject;
    if (data.topic === undefined) delete data.topic;
    await assertFails(setDoc(target(db, "owner-test", data.id), data));
  }
  await assertFails(setDoc(target(db, "owner-test", "missing-recording-task"), {
    ...baseTask,
    id: "missing-recording-task",
    activityType: "watch-recording",
    topicIds: ["motion"],
    recordingId: "missing-recording",
  }));
  const legacySession = {
    ...value,
    id: "activity-session",
    kind: "session",
    subject: "physics",
    started: "2026-12-13T10:00:00.000Z",
    ended: "2026-12-13T10:10:00.000Z",
    seconds: 600,
    paused: 0,
    mode: "Manual",
    activityType: "live-class",
    topicIds: ["motion", "waves"],
  };
  await assertSucceeds(setDoc(target(db, "owner-test", legacySession.id), legacySession));
  await assertFails(setDoc(target(db, "owner-test", "activity-on-event"), { ...value, id: "activity-on-event", kind: "event", activityType: "school" }));
  await assertFails(setDoc(target(db, "owner-test", "bad-source"), { ...baseTask, id: "bad-source", backlogSource: { kind: "unknown", sourceId: "m" } }));
  await assertSucceeds(setDoc(target(db, "owner-test", "lesson-1"), {
    ...value,
    id: "lesson-1",
    kind: "lesson",
    subject: "physics",
    date: "2026-12-13",
    source: "school",
    attendance: "missed",
    topicIds: ["motion"],
    caughtUpTopicIds: [],
  }));
  await assertSucceeds(setDoc(target(db, "owner-test", "source-task"), { ...baseTask, id: "source-task", backlogSource: { kind: "lesson", sourceId: "lesson-1", topicId: "motion" } }));
});
test("recording and recurring commitment contracts are bounded", async () => {
  const db = env.authenticatedContext("owner-test", password).firestore();
  await assertSucceeds(setDoc(target(db, "owner-test", "physics"), {
    ...value,
    id: "physics",
    kind: "subject",
    title: "Physics",
  }));
  await assertSucceeds(setDoc(target(db, "owner-test", "lesson-rule"), {
    ...value,
    id: "lesson-rule",
    kind: "lesson",
    subject: "physics",
    date: "2026-12-15",
    source: "tuition",
    attendance: "attended",
    topicIds: ["motion"],
    caughtUpTopicIds: [],
  }));
  const recording = { ...value, id: "recording-rule", kind: "recording", lessonId: "lesson-rule", subject: "physics", title: "Class replay", durationSeconds: 3600, playbackRate: 1.5, extraLearningMinutes: 20, watchedSeconds: 900 };
  await assertSucceeds(setDoc(target(db, "owner-test", recording.id), recording));
  await assertFails(setDoc(target(db, "owner-test", "recording-bad-url"), { ...recording, id: "recording-bad-url", url: "javascript:alert(1)" }));
  await assertFails(setDoc(target(db, "owner-test", "recording-bad-progress"), { ...recording, id: "recording-bad-progress", watchedSeconds: 3601 }));
  const series = { ...value, id: "series-rule", kind: "commitmentSeries", title: "Weekly class", category: "tuition", subject: "physics", weekdays: [2, 4], startDate: "2026-12-15", endDate: "2027-01-15", startMinute: 540, durationMinutes: 90 };
  await assertSucceeds(setDoc(target(db, "owner-test", series.id), series));
  await assertFails(setDoc(target(db, "owner-test", "series-bad-day"), { ...series, id: "series-bad-day", weekdays: [2, 2] }));
  await assertFails(setDoc(target(db, "owner-test", "series-overflow"), { ...series, id: "series-overflow", startMinute: 1430, durationMinutes: 60 }));
  const school = { ...value, id: "school-subject-block", kind: "block", category: "school", subject: "physics", date: "2026-12-15", time: "09:00", minutes: 90, seriesId: series.id };
  await assertSucceeds(setDoc(target(db, "owner-test", school.id), school));
  await assertFails(setDoc(target(db, "owner-test", "personal-subject-block"), { ...school, id: "personal-subject-block", category: "meal" }));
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
test("unconfigured rules deny even the placeholder account", async () => {
  const unconfigured = await initializeTestEnvironment({
    projectId: "demo-studyforge",
    firestore: { rules: template },
  });
  try {
    const db = unconfigured
      .authenticatedContext("STUDYFORGE_NADULA_UID_REQUIRED", password)
      .firestore();
    for (const uid of ["STUDYFORGE_NADULA_UID_REQUIRED", "STUDYFORGE_HESARA_UID_REQUIRED"]) {
      await assertFails(setDoc(target(db, uid), value));
      await assertFails(getDoc(target(db, uid)));
    }
  } finally {
    await unconfigured.cleanup();
  }
});
