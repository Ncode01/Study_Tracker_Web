import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

const projectId = "demo-studyforge";
const shardSize = 5;
const node = process.execPath;
const playwrightCli = "node_modules/@playwright/test/cli.js";
const require = createRequire(import.meta.url);
const firebasePackagePath = require.resolve("firebase-tools/package.json");
const firebasePackage = require(firebasePackagePath);
const firebaseCli = resolve(dirname(firebasePackagePath), firebasePackage.bin.firebase);
const parseSuites = (suites = []) => suites.flatMap((suite) => [
  ...(suite.specs ?? []),
  ...parseSuites(suite.suites ?? []),
]);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
    ...options,
  });
  if (result.error) throw result.error;
  return result;
}

function reportFrom(stdout, markerPrefix = "STUDYFORGE_TEST_RESULT ") {
  const line = stdout.split(/\r?\n/).findLast((entry) => entry.startsWith(markerPrefix));
  if (!line) return undefined;
  try {
    return JSON.parse(line.slice(markerPrefix.length));
  } catch {
    return undefined;
  }
}

function runOneEmulatorShard(locations, index, count) {
  const env = {
    ...process.env,
    STUDYFORGE_TEST_LOCATIONS: JSON.stringify(locations),
  };
  const result = run(node, [firebaseCli,
    "--config", "firebase.emulator.json",
    "emulators:exec", "--only", "auth,firestore", "--project", projectId,
    "node tests/browser/run.mjs",
  ], { env });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  const summary = reportFrom(result.stdout);
  if (!summary || summary.discovered !== locations.length || summary.executed !== locations.length || summary.skipped !== 0)
    return { index, count, discovered: locations.length, executed: summary?.executed ?? 0, passed: summary?.passed ?? 0, failed: locations.length - (summary?.passed ?? 0), skipped: summary?.skipped ?? 0, exitCode: 1 };
  return { index, count, ...summary, exitCode: result.status ?? summary.exitCode ?? 1 };
}

if (process.env.INK_TEST_PATTERN) {
  const env = { ...process.env };
  delete env.STUDYFORGE_TEST_LOCATIONS;
  const result = run(node, [firebaseCli,
    "--config", "firebase.emulator.json",
    "emulators:exec", "--only", "auth,firestore", "--project", projectId,
    "node tests/browser/run.mjs",
  ], { env });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.status ?? 1;
} else {
  const listed = run(node, [playwrightCli, "test", "--list", "--reporter=json"]);
  if (listed.status !== 0) {
    process.stderr.write(listed.stderr || "Playwright test discovery failed.\n");
    process.exitCode = 1;
  } else {
    const discovered = parseSuites(JSON.parse(listed.stdout).suites);
    if (!discovered.length || discovered.some((spec) => spec.tests?.length !== 1 || spec.tests[0].expectedStatus !== "passed")) {
      console.error("Every discovered browser test must be enabled and independently executable; none were skipped or repeated.");
      process.exitCode = 1;
    } else {
      const locations = discovered.map((spec) => `tests/browser/${spec.file}:${spec.line}`);
      if (new Set(locations).size !== locations.length) {
        console.error("Playwright discovery returned duplicate test locations.");
        process.exitCode = 1;
      } else {
        const groups = [];
        for (let start = 0; start < locations.length; start += shardSize)
          groups.push(locations.slice(start, start + shardSize));
        console.log(`Discovered ${locations.length} enabled browser tests; running each once in ${groups.length} fresh emulator shards of at most ${shardSize}.`);
        let passed = 0, failed = 0, executed = 0, skipped = 0;
        const failures = [];
        for (const [offset, group] of groups.entries()) {
          const shard = runOneEmulatorShard(group, offset + 1, groups.length);
          passed += shard.passed;
          failed += shard.failed;
          executed += shard.executed;
          skipped += shard.skipped;
          if (shard.exitCode !== 0) failures.push(shard.index);
          console.log(`Shard ${shard.index}/${shard.count}: discovered ${shard.discovered}, executed ${shard.executed}, passed ${shard.passed}, failed ${shard.failed}, skipped ${shard.skipped}.`);
        }
        const complete = executed === locations.length && skipped === 0;
        console.log(`E2E aggregate: discovered ${locations.length}, executed ${executed}, passed ${passed}, failed ${failed}, skipped ${skipped}, shards ${groups.length}.`);
        if (!complete || failed !== 0 || failures.length) {
          if (failures.length) console.error(`Failed shard(s): ${failures.join(", ")}. No shard was retried.`);
          process.exitCode = 1;
        }
      }
    }
  }
}
