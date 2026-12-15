const UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const PROJECT_PATTERN = /^[a-z][a-z0-9-]+$/;
const NADULA_PLACEHOLDER = "STUDYFORGE_NADULA_UID_REQUIRED";
const HESARA_PLACEHOLDER = "STUDYFORGE_HESARA_UID_REQUIRED";

export function validateProject(projectArgument, configuredProject) {
  if (!configuredProject || !PROJECT_PATTERN.test(configuredProject)) {
    throw new Error("Set a valid VITE_FIREBASE_PROJECT_ID before deploying.");
  }
  if (projectArgument !== configuredProject) {
    throw new Error("Pass the configured project ID explicitly: npm run deploy -- PROJECT_ID");
  }
  return configuredProject;
}

export function validateWebConfig(env) {
  if (![env.VITE_FIREBASE_API_KEY, env.VITE_FIREBASE_AUTH_DOMAIN, env.VITE_FIREBASE_APP_ID].every(Boolean)) {
    throw new Error("Set the Firebase API key, auth domain, and app ID before deploying.");
  }
}

export function validateOwners(nadulaUid, hesaraUid) {
  const values = [nadulaUid, hesaraUid];
  if (values.some((uid) => !uid || !UID_PATTERN.test(uid) || uid === NADULA_PLACEHOLDER || uid === HESARA_PLACEHOLDER)) {
    throw new Error("Set both account UIDs using the accepted Firebase UID format.");
  }
  if (nadulaUid === hesaraUid) throw new Error("The two account UIDs must be distinct.");
  return values;
}

export function renderRules(template, nadulaUid, hesaraUid) {
  const [nadula, hesara] = validateOwners(nadulaUid, hesaraUid);
  const ownerTarget = `let owners = ['${NADULA_PLACEHOLDER}', '${HESARA_PLACEHOLDER}'];`;
  if (template.split(ownerTarget).length !== 2 ||
      template.split(`uid != '${NADULA_PLACEHOLDER}'`).length !== 2 ||
      template.split(`uid != '${HESARA_PLACEHOLDER}'`).length !== 2) {
    throw new Error("Firestore rules template does not contain the expected unique owner and rejection checks.");
  }
  return template.replace(ownerTarget, `let owners = ['${nadula}', '${hesara}'];`);
}

export const deploymentTargets = Object.freeze({ hosting: ["hosting"], rules: ["firestore:rules"] });
