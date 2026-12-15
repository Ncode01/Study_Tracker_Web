import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
