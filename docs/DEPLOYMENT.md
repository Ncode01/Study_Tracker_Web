# Firebase deployment

The existing `studyforge-web-spyem6` project remains on the Spark plan. Deployment is split into Hosting and Firestore rules commands so the default Firebase configuration cannot publish the raw placeholder rules.

## Prerequisites

Create the ignored `.env.local` from `.env.example`. Set `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_NADULA_UID`, and `VITE_FIREBASE_HESARA_UID`. The two UIDs must be distinct Firebase account IDs. Keep passwords and service account credentials out of Vite variables and the repository.

The rules allow only the two configured password-authenticated accounts to access `users/{uid}/records/{recordId}` in their own workspace. The checked-in rules intentionally contain placeholder owners and reject those identities. Never deploy `firestore.rules` directly: doing so would deny the real owners, and changing the rule to allow arbitrary signed-in users would remove the account allowlist.

## Hosting only

```sh
npm ci
npx firebase login
npm run deploy -- YOUR_FIREBASE_PROJECT_ID
```

The argument must match `VITE_FIREBASE_PROJECT_ID`. This command builds the frontend, validates the Firebase web configuration and both account UIDs, then invokes Firebase with `--only hosting`. The root `firebase.json` contains Hosting settings only.

## Firestore rules only

```sh
npm run deploy:rules -- YOUR_FIREBASE_PROJECT_ID
```

This command validates the explicit project ID and the two distinct account UIDs, renders only the owner allowlist entries into a temporary rules file, and invokes Firebase with `--only firestore:rules`. It does not require the web API key, auth domain or app ID. Temporary files are removed whether deployment succeeds or fails. It does not publish Hosting, indexes or authentication configuration.

## Local verification

```sh
npm run test:deployment
npm run test:rules
INK_TEST_PATTERN="configured accounts have isolated workspaces" npm run test:e2e
```

Both emulator commands use `firebase.emulator.json`, with Auth on port 9099, Firestore on port 8180 and the emulator UI disabled. They use disposable emulator fixtures; production authentication and Firestore are not accessed.

## Failures and production reconciliation

If validation fails, correct the ignored local environment values and rerun the command. If Firebase reports a permissions, project or rules error, stop and resolve it with the project owner before retrying. Do not work around a failed deployment by deploying the raw template or broadening its authorization.

Local tests verify the committed template and generated fixture rules. They do not verify the rules currently deployed in production. Reconciliation of live rules still requires the owner's authorized verification in the Firebase project. After authorized deployment, verify both account sign-ins and deep links such as `/planner`.
