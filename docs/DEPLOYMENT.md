# Firebase Hosting deployment

After completing [Firebase setup](FIREBASE_SETUP.md), verify that the intended Firebase project is on Spark and that you have permission to deploy Firestore rules and Hosting. From the repository root:

```sh
npm ci
npx firebase login
npx firebase projects:list
npm run deploy -- YOUR_FIREBASE_PROJECT_ID
```

The provided project argument must match `VITE_FIREBASE_PROJECT_ID`. The script validates all web settings and the owner UID before deploying, uses the built `dist` directory, and sends the generated owner-only rules, indexes, and Hosting configuration to that project. The Firebase CLI prints the Hosting URL. In a browser, check a deep link such as `/planner`, sign in with the owner Google account, save a test record, reload to verify it persisted, and remove the test record with confirmation. Verify a different account is denied.

## Live deployment status

Verified on 2026-11-23:

- Project: `study-tracker-abdb2` (`study tracker`)
- Plan: Spark; no billing account is linked
- Hosting: <https://study-tracker-abdb2.web.app>
- Authentication: Google Sign-In enabled for the configured owner; Hosting domains and `localhost` authorized
- Firestore: Standard/free-tier `(default)` database in Mumbai (`asia-south1`) with deletion protection enabled
- Security: owner-only rules and the empty composite-index configuration deployed
- Hosting: SPA rewrites, immutable asset caching, and security headers deployed; the root and `/planner` return HTTP 200

The ignored `.env.local` in the configured checkout contains the public Firebase web settings and owner UID. It is intentionally not committed. Future deployments from a fresh checkout must recreate that file from the Firebase web app and owner account before running the guarded deploy command.
