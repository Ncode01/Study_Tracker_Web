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
      rules: template.replace(
        "let owner = 'STUDYFORGE_OWNER_UID_REQUIRED';",
        "let owner = 'owner-test';",
      ),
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
test("owner can read and write only their records", async () => {
  const db = env.authenticatedContext("owner-test").firestore();
  await assertSucceeds(setDoc(target(db), value));
  await assertSucceeds(getDoc(target(db)));
  await assertFails(getDoc(target(db, "other")));
});
test("other accounts and anonymous users are denied", async () => {
  for (const db of [
    env.authenticatedContext("other").firestore(),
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
      .authenticatedContext("STUDYFORGE_OWNER_UID_REQUIRED")
      .firestore();
    await assertFails(
      setDoc(target(db, "STUDYFORGE_OWNER_UID_REQUIRED"), value),
    );
    await assertFails(getDoc(target(db, "STUDYFORGE_OWNER_UID_REQUIRED")));
  } finally {
    await unconfigured.cleanup();
  }
});
