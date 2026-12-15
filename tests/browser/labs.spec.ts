import { test, expect, type Page } from "@playwright/test";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, writeBatch } from "firebase/firestore";
import { defaultSubjects, type Item } from "../../src/domain";
import { dayKey, shiftDay, colomboTime } from "../../src/calculations";

const uid = process.env.VITE_FIREBASE_HESARA_UID!;
const subject = defaultSubjects()[0];
const today = dayKey();
const tomorrow = shiftDay(today, 1);
const created = new Date().toISOString();
async function clearAndSeed(records: Item[]) {
  const env = await initializeTestEnvironment({ projectId: "demo-studyforge" });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const existing = await getDocs(collection(db, "users", uid, "records"));
      const batch = writeBatch(db);
      existing.docs.forEach(d => batch.delete(d.ref));
      records.forEach(record => batch.set(doc(db, "users", uid, "records", record.id), record));
      await batch.commit();
    });
  } finally { await env.cleanup(); }
}
async function signIn(page: Page) {
  await page.goto("/labs");
  await page.getByLabel("Username").fill("hesara");
  await page.getByLabel("Password").fill("emulator-fixture");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Logic Labs" })).toBeVisible();
}
test.beforeEach(async () => {
  const env = await initializeTestEnvironment({ projectId: "demo-studyforge" });
  try { await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const docs = await getDocs(collection(db, "users", uid, "records"));
    const batch = writeBatch(db); docs.docs.forEach(d => batch.delete(d.ref)); await batch.commit();
  }); } finally { await env.cleanup(); }
});
test("Labs demonstrates isolated scenarios, recorded evidence, and recovery actions", async ({ page }) => {
  const topic: Item<"topic"> = { kind:"topic", id:"labs-topic", created, track:"al-2028", subject:subject.id, title:"Synthetic topic", order:0, status:"Practicing", mastery:"Developing", difficulty:"Medium", minutes:30, learning:"Practicing", schedule:{stage:1,due:today,enrolled:shiftDay(today,-3),lastEventId:"labs-review-1"}, revisionSeq:1 };
  const planner: Item<"plannerDay"> = {kind:"plannerDay",id:"planner-day-"+today,created,track:"al-2028",date:today,startMinute:0,endMinute:1439,focusBudgetMinutes:240,blockMinutes:60,breakMinutes:5};
  const task: Item<"task"> = {kind:"task",id:"labs-task",created,track:"al-2028",subject:subject.id,title:"Synthetic practice task",date:today,priority:"High",minutes:30,purpose:"Practicing",activityType:"self-study",topicIds:[topic.id]};
  const futurePlanner: Item<"plannerDay"> = {kind:"plannerDay",id:"planner-day-"+tomorrow,created,track:"al-2028",date:tomorrow,startMinute:480,endMinute:1080,focusBudgetMinutes:150,blockMinutes:60,breakMinutes:5};
  const futureTask: Item<"task"> = {kind:"task",id:"labs-future-task",created,track:"al-2028",subject:subject.id,title:"Tomorrow synthetic task",date:tomorrow,priority:"High",minutes:90,purpose:"Practicing",activityType:"self-study",topicIds:[topic.id]};
  const futureTask2: Item<"task"> = {kind:"task",id:"labs-future-task-2",created,track:"al-2028",subject:subject.id,title:"Second synthetic task",date:tomorrow,priority:"Normal",minutes:30,purpose:"Practicing",activityType:"self-study",topicIds:[topic.id],order:1};
  const openTask: Item<"task"> = {kind:"task",id:"labs-open-task",created,track:"al-2028",subject:subject.id,title:"Synthetic open task",priority:"Normal",minutes:20,purpose:"Practicing",activityType:"self-study",topicIds:[topic.id]};
  const session: Item<"session"> = {kind:"session",id:"labs-session",created,track:"al-2028",subject:subject.id,title:"Recorded practice",started:colomboTime(today,"09:00"),ended:colomboTime(today,"09:35"),seconds:1800,paused:300,mode:"Manual",purpose:"Practicing",activityType:"self-study",topicIds:[topic.id]};
  const review: Item<"topicReview"> = {kind:"topicReview",id:"labs-review-1",created,track:"al-2028",subject:subject.id,topic:topic.id,date:today,outcome:"Struggled",sequence:1,after:topic.schedule!,intervalDays:1};
  const lesson: Item<"lesson"> = {kind:"lesson",id:"labs-missed-lesson",created,track:"al-2028",subject:subject.id,source:"school",date:shiftDay(today,-1),topicIds:[topic.id],attendance:"missed",caughtUpTopicIds:[]};
  const recording: Item<"recording"> = {kind:"recording",id:"labs-recording",created,track:"al-2028",lessonId:lesson.id,subject:subject.id,title:"Synthetic missed-class recording",durationSeconds:3600,playbackRate:1,extraLearningMinutes:0,watchedSeconds:0};
  const assessment: Item<"assessment"> = {kind:"assessment",id:"labs-assessment",created,track:"al-2028",subject:subject.id,title:"Synthetic marked attempt",date:today,score:1,maximum:2};
  const paper: Item<"paperPractice"> = {kind:"paperPractice",id:"labs-paper",created,track:"al-2028",subject:subject.id,title:"Synthetic practice paper",topicIds:[topic.id],assessmentId:assessment.id};
  const mistake: Item<"mistake"> = {kind:"mistake",id:"labs-mistake",created,track:"al-2028",subject:subject.id,topic:topic.id,title:"Synthetic calculation mistake",assessment:assessment.id,category:"Calculation"};
  const retest: Item<"retest"> = {kind:"retest",id:"labs-retest",created,track:"al-2028",subject:subject.id,mistake:mistake.id,date:today,outcome:"Solved independently"};
  const exam: Item<"exam"> = {kind:"exam",id:"labs-exam",created,track:"al-2028",subject:subject.id,title:"Synthetic next exam",date:shiftDay(today,5),scopeStatus:"confirmed",topicIds:[topic.id]};
  await clearAndSeed([...defaultSubjects(),topic,planner,task,futurePlanner,futureTask,futureTask2,openTask,session,review,lesson,recording,assessment,paper,mistake,retest,exam]);
  await signIn(page);
  await page.getByLabel("Plan date").fill(tomorrow);
  await page.getByLabel("Daily focus budget").fill("90");
  await page.getByLabel("Start late by minutes").fill("540");
  await page.getByLabel("Scenario B delay in minutes").fill("540");
  await expect(page.getByRole("heading", {name:"1. Schedule simulator"})).toBeVisible();
  await expect(page.getByRole("heading", {name:"Start late"})).toBeVisible();
  await expect(page.getByRole("heading", {name:"Lost-time window"})).toBeVisible();
  await expect(page.getByRole("heading", {name:"Lower focus budget"})).toBeVisible();
  await expect(page.getByRole("heading", {name:"Different break cadence"})).toBeVisible();
  await expect(page.getByRole("heading", {name:"Finish earlier"})).toBeVisible();
  await expect(page.getByRole("heading", {name:"Start late"}).locator("..")).toContainText("Lost projection: Tomorrow synthetic task");
  await expect(page.getByRole("heading", {name:"Lost-time window"}).locator("..")).toContainText("Simulated lost time");
  await expect(page.getByText(/Tomorrow synthetic task/).first()).toBeVisible();
  await expect(page.getByRole("heading", {name:"Custom scenario B"}).locator(".." )).toContainText("Lost projection: Tomorrow synthetic task");
  await expect(page.getByText(/Synthetic open task · 20 min · fits in/)).toBeVisible();
  await page.screenshot({path:"docs/rhythm-labs/screenshots/logic-labs-desktop.png",fullPage:true});
  await page.getByRole("heading", {name:"Chronological replay"}).scrollIntoViewIfNeeded();
  await expect(page.getByText(/09:00–09:35: Pure Mathematics · 30m/)).toBeVisible();
  await expect(page.getByRole("heading", {name:"Measured subject mix"})).toBeVisible();
  await expect(page.getByText(/Current recorded plan for .* reserved\. Measured for/)).toBeVisible();
  await expect(page.getByRole("heading", {name:"Revision confidence evidence"})).toBeVisible();
  await expect(page.getByText(/latest Struggled/)).toBeVisible();
  await expect(page.getByText(/Synthetic practice paper:.*Solved independently/)).toBeVisible();
  await expect(page.getByRole("button", {name:"Copy private debrief"})).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", {name:"Copy private debrief"}).click();
  await expect(page.getByRole("button", {name:"Copied"})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:"docs/rhythm-labs/screenshots/logic-labs-mobile.png",fullPage:true});
  await expect(page.getByRole("heading", {name:"Evidence-based next actions"})).toBeVisible();
  await expect(page.getByText(/Synthetic missed-class recording/).first()).toBeVisible();
  await expect(page.getByText(/Synthetic next exam/).first()).toBeVisible();
  await expect(page.getByText(new RegExp(`${today}: 30m measured, 1 outcomes`))).toBeVisible();
});
