import {
  readFileSync,
  mkdtempSync,
  writeFileSync,
  cpSync,
  rmSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadEnv } from "vite";

const env = loadEnv("production", process.cwd(), "VITE_FIREBASE_");
const uids = [env.VITE_FIREBASE_NADULA_UID, env.VITE_FIREBASE_HESARA_UID];
const project = env.VITE_FIREBASE_PROJECT_ID;
if (
  uids.some(
    (uid) =>
      !uid ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(uid) ||
      /^STUDYFORGE_(NADULA|HESARA)_UID_REQUIRED$/.test(uid),
  ) ||
  uids[0] === uids[1] ||
  !project ||
  !/^[a-z][a-z0-9-]+$/.test(project) ||
  !env.VITE_FIREBASE_API_KEY ||
  !env.VITE_FIREBASE_AUTH_DOMAIN ||
  !env.VITE_FIREBASE_APP_ID
) {
  throw new Error(
    "Set all Firebase web configuration values and two distinct account UIDs before deploying.",
  );
}
if (process.argv[2] !== project)
  throw new Error(
    "Pass the configured project ID explicitly: npm run deploy -- PROJECT_ID",
  );
const temp = mkdtempSync(join(tmpdir(), "studyforge-deploy-"));
try {
  for (const file of ["firebase.json", "firestore.indexes.json", "dist"])
    cpSync(file, join(temp, file), { recursive: true });
  const template = readFileSync("firestore.rules", "utf8");
  writeFileSync(
    join(temp, "firestore.rules"),
    template
      .replace("STUDYFORGE_NADULA_UID_REQUIRED", uids[0])
      .replace("STUDYFORGE_HESARA_UID_REQUIRED", uids[1]),
  );
  const result = spawnSync(
    process.execPath,
    [
      resolve("node_modules/firebase-tools/lib/bin/firebase.js"),
      "deploy",
      "--only",
      "auth,firestore:rules,firestore:indexes,hosting",
      "--project",
      project,
    ],
    { cwd: temp, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
