# StudyForge

A personal web workspace for Sri Lankan A/L 2028 Physical Science. Today, Syllabus, Focus, and Progress draw from your recorded study, school and tuition coverage, exam scopes, and topic reviews. A fresh workspace starts with four subjects and an empty syllabus.

The Trululu pilot provides Today, Studies, Planner and Notebook for the configured pilot account. See [pilot features](docs/FEATURES.md#trululu-pilot) and [verification notes](docs/IMPLEMENTATION.md#phase-2-verification). Deploy the updated owner-only rules with the UI.

Live app: [studyforge-web-spyem6.web.app](https://studyforge-web-spyem6.web.app)

## Local development

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Configure Firebase before opening a workspace. The app accepts the two provisioned usernames, `nadula` and `hesara`, and stores their records separately in Firestore on Firebase Spark. Each workspace uses one live records listener and a persistent IndexedDB cache. Cached data is read-only while offline.

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run test:rules
```

Set `STUDYFORGE_CHROMIUM` to the executable path to use system Chromium. Browser and rules tests require Java 21 and access to download the Firestore emulator on the first run.

See [Firebase setup](docs/FIREBASE_SETUP.md), [deployment](docs/DEPLOYMENT.md), [architecture](docs/ARCHITECTURE.md), and the [implementation status](docs/IMPLEMENTATION.md).

For a detailed guide to current workflows and their limits, see the [feature guide](docs/FEATURES.md).

## Android app (Trululu / Flutter)

The repository also includes the Flutter Android app in [`apps/android/`](apps/android/), the shared cross-platform schema contract in [`shared/schema/`](shared/schema/), and the 9 extracted Stitch UI references in [`design/stitch/`](design/stitch/). See [mobile architecture and build instructions](docs/MOBILE_ARCHITECTURE.md).
