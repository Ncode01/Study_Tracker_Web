# Firebase Setup & Deployment

StudyForge uses a single **Firebase Spark** project shared by both the Web and Android apps. Never upgrade to Blaze or add Cloud Functions without explicit approval.

## Production Project

- **Project ID:** `studyforge-web-spyem6`
- **Plan:** Spark (free tier)
- **Hosting:** <https://studyforge-web-spyem6.web.app>
- **Firestore:** Standard `(default)` database in Mumbai (`asia-south1`)
- **Authentication:** Email/Password for the two provisioned accounts (`nadula@studyforge.example`, `hesara@studyforge.example`); public signup disabled
- **Firestore collection:** `users/{uid}/records/{recordId}` (+ web optimistic-concurrency stamps under `users/{uid}/relationshipVersions/{bucket}`)

## Web Local Configuration

1. Copy `.env.example` to an ignored `.env.local`.
2. Fill in the web app settings (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`).
3. Set `VITE_FIREBASE_NADULA_UID` and `VITE_FIREBASE_HESARA_UID` to the two provisioned Firebase Auth UIDs.
4. Restart Vite after editing `.env.local`.
5. Run `npm.cmd run test:rules` to verify owner-only access rules locally.

> The checked-in `firestore.rules` contains placeholder strings (`STUDYFORGE_NADULA_UID_REQUIRED`, `STUDYFORGE_HESARA_UID_REQUIRED`) so it denies access until the deploy script or test runner substitutes the two UIDs into a temporary copy.

## Android Local Configuration

Create an ignored `apps/android/dart_defines.local.json` containing:

- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_APP_ID`
- `FIREBASE_MESSAGING_SENDER_ID`
- `FIREBASE_NADULA_UID`
- `FIREBASE_HESARA_UID`

Pass it at runtime via `--dart-define-from-file=dart_defines.local.json`. Never commit this file, `google-services.json`, account passwords, or service-account credentials.

## Deploying Web & Firestore Rules

Deployment requires explicit authorization, a passing check suite (`typecheck`, `lint`, `test`, `build`, `test:rules`), and a configured `.env.local`:

```powershell
npm.cmd ci
npx.cmd firebase login
npx.cmd firebase projects:list
npm.cmd run deploy -- studyforge-web-spyem6
```

`scripts/deploy.mjs`:
1. Validates all `VITE_FIREBASE_*` values and ensures both UIDs are distinct and non-placeholder.
2. Requires the CLI argument to exactly match `VITE_FIREBASE_PROJECT_ID`.
3. Copies `firebase.json`, `firestore.indexes.json`, `dist/`, and a temp `firestore.rules` with UID placeholders substituted.
4. Runs `firebase deploy --only auth,firestore:rules,firestore:indexes,hosting`.

Always deploy updated **Firestore rules and Web UI together** so `relationshipVersions` guards and schema rules match client writes.

### Post-Deploy Smoke Check

- Verify both account sign-ins (`nadula`, `hesara`) succeed and stay isolated.
- Verify a deep link (e.g., `/planner` or `/syllabus/journey`) loads via the SPA rewrite in `firebase.json`.
- Never write synthetic test records into production; use the local `demo-studyforge` emulator for write tests.

## Emulators

Configured in `firebase.json`:
- **Auth emulator:** port `9099`
- **Firestore emulator:** port `8180`
- **Emulator UI:** disabled
