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
