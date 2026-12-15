import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadEnv } from "vite";
import { renderRules, validateOwners, validateProject, validateWebConfig, deploymentTargets } from "./deployment-config.mjs";

const mode = process.argv[2];
const project = validateProject(process.argv[3], loadEnv("production", process.cwd(), "VITE_FIREBASE_").VITE_FIREBASE_PROJECT_ID);
const env = loadEnv("production", process.cwd(), "VITE_FIREBASE_");
if (mode === "hosting") validateWebConfig(env);
validateOwners(env.VITE_FIREBASE_NADULA_UID, env.VITE_FIREBASE_HESARA_UID);
if (mode !== "hosting" && mode !== "rules") throw new Error("Choose a deployment target: hosting or rules.");

let configPath;
let tempDir;
try {
  if (mode === "rules") {
    tempDir = mkdtempSync(join(tmpdir(), "studyforge-rules-"));
    const rulesPath = join(tempDir, "firestore.rules");
    configPath = join(tempDir, "firebase.json");
    writeFileSync(rulesPath, renderRules(readFileSync("firestore.rules", "utf8"), env.VITE_FIREBASE_NADULA_UID, env.VITE_FIREBASE_HESARA_UID));
    writeFileSync(configPath, JSON.stringify({ firestore: {
      rules: rulesPath,
      indexes: resolve("firestore.indexes.json"),
    } }));
  }
  const args = [
    "node_modules/firebase-tools/lib/bin/firebase.js", "deploy",
    "--only", deploymentTargets[mode].join(","), "--project", project,
    ...(configPath ? ["--config", configPath] : []),
  ];
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
}
