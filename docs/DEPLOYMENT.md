# Firebase Hosting deployment

After completing [Firebase setup](FIREBASE_SETUP.md), verify that the intended Firebase project is on Spark and that you have permission to deploy Firestore rules and Hosting. From the repository root:

```sh
npm ci
npx firebase login
npx firebase projects:list
npm run deploy -- YOUR_FIREBASE_PROJECT_ID
```

The provided project argument must match `VITE_FIREBASE_PROJECT_ID`. The script validates all web settings and the owner UID before deploying, uses the built `dist` directory, and sends the generated owner-only rules, indexes, and Hosting configuration to that project. The Firebase CLI prints the Hosting URL. In a browser, check a deep link such as `/planner`, sign in with the owner Google account, save a test record, reload to verify it persisted, and remove the test record with confirmation. Verify a different account is denied.

Current status: prepared for initial configuration. No live project or deployment was verified during implementation.
