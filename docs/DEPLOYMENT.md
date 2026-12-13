# Firebase Hosting deployment

After completing [Firebase setup](FIREBASE_SETUP.md), verify that the intended Firebase project is on Spark and that you have permission to deploy Firestore rules and Hosting. From the repository root:

```sh
npm ci
npx firebase login
npx firebase projects:list
npm run deploy -- YOUR_FIREBASE_PROJECT_ID
```

The project argument must match `VITE_FIREBASE_PROJECT_ID`. The script validates the web settings and both account UIDs, then publishes the configured password provider, generated owner-only rules, indexes, and Hosting. The Firebase CLI prints the Hosting URL. Verify both username/password sign-ins and a deep link such as `/planner`. Use the emulator for write tests.

## Firebase project

- Project ID: `studyforge-web-spyem6`
- Plan: Spark
- Hosting: <https://studyforge-web-spyem6.web.app>
- Firestore: Standard `(default)` database in Mumbai (`asia-south1`)
- Authentication: Email/Password for the two provisioned StudyForge accounts, with public signup disabled

Create the ignored `.env.local` with the public web settings and both account UIDs before deploying from a fresh checkout.
