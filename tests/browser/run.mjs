import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { renderRules } from "../../scripts/deployment-config.mjs";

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
    rules: renderRules(readFileSync("firestore.rules", "utf8"), env.VITE_FIREBASE_NADULA_UID, env.VITE_FIREBASE_HESARA_UID),
  },
});
const countSpecs = (suites = []) => suites.reduce(
  (sum, suite) => sum + (suite.specs?.length ?? 0) + countSpecs(suite.suites ?? []),
  0,
);
try {
  const locations = process.env.STUDYFORGE_TEST_LOCATIONS
    ? JSON.parse(process.env.STUDYFORGE_TEST_LOCATIONS)
    : [];
  if (!Array.isArray(locations) || locations.some((location) => typeof location !== "string"))
    throw new Error("STUDYFORGE_TEST_LOCATIONS must be a JSON array of Playwright test locations.");
  const cli = "node_modules/@playwright/test/cli.js";
  const filters = [
    ...locations,
    ...(process.env.INK_TEST_PATTERN ? ["--grep", process.env.INK_TEST_PATTERN] : []),
  ];
  const listed = spawnSync(
    process.execPath,
    [cli, "test", ...filters, "--list", "--reporter=json", "--retries=0"],
    { env, encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
  );
  if (listed.error) throw listed.error;
  if (listed.status !== 0) throw new Error(listed.stderr || "Playwright could not list selected tests.");
  const listing = JSON.parse(listed.stdout);
  const selectedCount = countSpecs(listing.suites ?? []);
  if (!selectedCount || (locations.length && selectedCount !== locations.length))
    throw new Error(`Selected ${locations.length} locations but Playwright discovered ${selectedCount} tests.`);

  const result = spawnSync(
    process.execPath,
    [
      cli,
      "test",
      ...filters,
      "--workers=1",
      "--retries=0",
      "--reporter=json",
    ],
    { env, encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
  );
  if (result.error) throw result.error;
  if (result.stderr) process.stderr.write(result.stderr);
  const report = JSON.parse(result.stdout);
  const stats = report.stats ?? {};
  const passed = stats.expected ?? 0;
  const failed = (stats.unexpected ?? 0) + (stats.flaky ?? 0) + (stats.interrupted ?? 0);
  const skipped = stats.skipped ?? 0;
  const executed = passed + failed + skipped;
  const valid = executed === selectedCount && skipped === 0;
  console.log(`STUDYFORGE_TEST_RESULT ${JSON.stringify({ discovered: selectedCount, executed, passed, failed, skipped, exitCode: result.status ?? 1 })}`);
  if (result.status !== 0 || !valid) {
    for (const suite of report.suites ?? []) {
      for (const spec of suite.specs ?? []) {
        for (const test of spec.tests ?? []) {
          if (test.status !== "expected")
            console.error(`Failed browser test: ${spec.file}:${spec.line} ${spec.title} (${test.status})`);
          if (test.status !== "expected") {
            const message = test.results?.at(-1)?.error?.message;
            if (message) console.error(message.slice(0, 5000));
          }
        }
      }
    }
  }
  process.exitCode = result.status === 0 && valid ? 0 : 1;
} finally {
  await fixture.cleanup();
}
