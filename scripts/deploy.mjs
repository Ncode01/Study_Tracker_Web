import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnv } from "vite";
import { renderRules, validateOwners, validateProject, validateWebConfig, deploymentTargets } from "./deployment-config.mjs";

export function deploy({ mode, project, env, cwd = process.cwd(), run = spawnSync }) {
  if (mode !== "hosting" && mode !== "rules") throw new Error("Choose a deployment target: hosting or rules.");
  if (mode === "hosting") validateWebConfig(env);
  validateOwners(env.VITE_FIREBASE_NADULA_UID, env.VITE_FIREBASE_HESARA_UID);
  validateProject(project, env.VITE_FIREBASE_PROJECT_ID);

  let tempDir;
  try {
    let configPath;
    if (mode === "rules") {
      tempDir = mkdtempSync(join(tmpdir(), "studyforge-rules-"));
      const rulesPath = join(tempDir, "firestore.rules");
      configPath = join(tempDir, "firebase.json");
      writeFileSync(rulesPath, renderRules(readFileSync(join(cwd, "firestore.rules"), "utf8"), env.VITE_FIREBASE_NADULA_UID, env.VITE_FIREBASE_HESARA_UID));
      // Firebase CLI resolves rules paths relative to the config file's directory.
      writeFileSync(configPath, JSON.stringify({ firestore: { rules: "firestore.rules" } }));
    }
    const args = [
      join(cwd, "node_modules/firebase-tools/lib/bin/firebase.js"), "deploy",
      "--only", deploymentTargets[mode].join(","), "--project", project,
      ...(configPath ? ["--config", configPath] : []),
    ];
    const result = run(process.execPath, args, { cwd, stdio: "inherit" });
    if (result.error) throw result.error;
    return result.status ?? 1;
  } finally {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replaceAll("\\", "/")}`).href) {
  try {
    const env = loadEnv("production", process.cwd(), "VITE_FIREBASE_");
    process.exitCode = deploy({ mode: process.argv[2], project: process.argv[3], env });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
