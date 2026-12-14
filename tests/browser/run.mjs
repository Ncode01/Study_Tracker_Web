import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";

const projectId = "demo-studyforge";
const emulator = "http://127.0.0.1:9099";
const env = {
  ...process.env,
  VITE_FIREBASE_API_KEY: "fake-api-key",
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: "demo-studyforge-web",
};

for (const name of ["nadula", "hesara"]) {
  const response = await fetch(
    `${emulator}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `${name}@studyforge.example`,
        password: "emulator-fixture",
      }),
    },
  );
  if (!response.ok) throw new Error(`Could not create the ${name} fixture.`);
  env[`VITE_FIREBASE_${name.toUpperCase()}_UID`] = (
    await response.json()
  ).localId;
}

const fixture = await initializeTestEnvironment({
  projectId,
  firestore: {
    rules: readFileSync("firestore.rules", "utf8")
      .replace("STUDYFORGE_NADULA_UID_REQUIRED", env.VITE_FIREBASE_NADULA_UID)
      .replace("STUDYFORGE_HESARA_UID_REQUIRED", env.VITE_FIREBASE_HESARA_UID),
  },
});
try {
  const result = spawnSync(
    process.execPath,
    [
      "node_modules/@playwright/test/cli.js",
      "test",
      "--workers=1",
      ...(process.env.INK_TEST_PATTERN
        ? ["--grep", process.env.INK_TEST_PATTERN]
        : []),
    ],
    { env, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await fixture.cleanup();
}
