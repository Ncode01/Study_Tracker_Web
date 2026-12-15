import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { deploy } from "../scripts/deploy.mjs";
import test from "node:test";
import { deploymentTargets, renderRules, validateOwners, validateProject } from "../scripts/deployment-config.mjs";

const template = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");

test("renders fixture owners only in the allowlist and preserves placeholder rejects", () => {
  const rendered = renderRules(template, "fixture-nadula", "fixture-hesara");
  assert.match(rendered, /let owners = \['fixture-nadula', 'fixture-hesara'\];/);
  assert.match(rendered, /uid != 'STUDYFORGE_NADULA_UID_REQUIRED'/);
  assert.match(rendered, /uid != 'STUDYFORGE_HESARA_UID_REQUIRED'/);
  assert.equal(rendered.includes("STUDYFORGE_NADULA_UID_REQUIRED', 'STUDYFORGE_HESARA_UID_REQUIRED"), false);
});

test("rejects missing, invalid, duplicate, and placeholder UIDs", () => {
  for (const pair of [[undefined, "valid"], ["valid", ""], ["bad uid", "valid"], ["same", "same"], ["STUDYFORGE_NADULA_UID_REQUIRED", "valid"], ["STUDYFORGE_HESARA_UID_REQUIRED", "valid"]]) {
    assert.throws(() => validateOwners(...pair));
  }
});

test("unexpected template fails safely", () => {
  assert.throws(() => renderRules(template.replace("let owners =", "let members ="), "nadula", "hesara"));
  assert.throws(() => renderRules(template + "\nlet owners = ['STUDYFORGE_NADULA_UID_REQUIRED', 'STUDYFORGE_HESARA_UID_REQUIRED'];", "nadula", "hesara"));
});

test("project argument must match configured project", () => {
  assert.equal(validateProject("studyforge-web-spyem6", "studyforge-web-spyem6"), "studyforge-web-spyem6");
  assert.throws(() => validateProject(undefined, "studyforge-web-spyem6"));
  assert.throws(() => validateProject("other-project", "studyforge-web-spyem6"));
});

test("default Firebase config is Hosting-only and deploy targets are explicit", () => {
  const config = JSON.parse(readFileSync(new URL("../firebase.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(config), ["hosting"]);
  assert.equal(deploymentTargets.hosting.join(","), "hosting");
  assert.equal(deploymentTargets.rules.join(","), "firestore:rules");
});

const env = {
  VITE_FIREBASE_PROJECT_ID: "studyforge-web-spyem6",
  VITE_FIREBASE_API_KEY: "fixture-key",
  VITE_FIREBASE_AUTH_DOMAIN: "fixture.firebaseapp.com",
  VITE_FIREBASE_APP_ID: "fixture-app",
  VITE_FIREBASE_NADULA_UID: "fixture-nadula",
  VITE_FIREBASE_HESARA_UID: "fixture-hesara",
};

test("deployment constructs Hosting-only arguments without contacting Firebase", () => {
  let invocation;
  const status = deploy({ mode: "hosting", project: env.VITE_FIREBASE_PROJECT_ID, env, cwd: process.cwd(), run: (...args) => {
    invocation = args;
    return { status: 0 };
  } });
  assert.equal(status, 0);
  assert.equal(invocation[0], process.execPath);
  assert.deepEqual(invocation[1].slice(1, 4), ["deploy", "--only", "hosting"]);
  assert.ok(invocation[1].includes("--project"));
  assert.equal(invocation[1].includes("--config"), false);
});

test("rules deployment uses a relative temporary config and cleans it after success", () => {
  let configPath;
  deploy({ mode: "rules", project: env.VITE_FIREBASE_PROJECT_ID, env, run: (_command, args) => {
    assert.deepEqual(args.slice(1, 4), ["deploy", "--only", "firestore:rules"]);
    configPath = args[args.indexOf("--config") + 1];
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    assert.equal(config.firestore.rules, "firestore.rules");
    assert.equal(existsSync(join(dirname(configPath), config.firestore.rules)), true);
    return { status: 0 };
  } });
  assert.equal(existsSync(configPath), false);
});

test("rules temporary configuration is cleaned after nonzero exit and execution failure", () => {
  for (const result of [{ status: 7 }, { error: new Error("runner failed") }]) {
    let configPath;
    if (result.error) {
      assert.throws(() => deploy({ mode: "rules", project: env.VITE_FIREBASE_PROJECT_ID, env, run: (_command, args) => {
        configPath = args[args.indexOf("--config") + 1];
        return result;
      } }), /runner failed/);
    } else {
      assert.equal(deploy({ mode: "rules", project: env.VITE_FIREBASE_PROJECT_ID, env, run: (_command, args) => {
        configPath = args[args.indexOf("--config") + 1];
        return result;
      } }), 7);
    }
    assert.equal(existsSync(configPath), false);
  }
});
