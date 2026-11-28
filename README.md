# StudyForge

A personal web study lab for Sri Lankan A/L Physical Science and AI Olympiad preparation. The dashboard reflects the records you enter. A fresh workspace contains editable subject/category names and no study activity.

Live app: [study-tracker-abdb2.web.app](https://study-tracker-abdb2.web.app)

## Local development

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Without Firebase web configuration the app opens in **Local demo**, with records stored in IndexedDB in the current browser. The app runs with no account or internet access after dependencies are installed. Back up local records before clearing site data.

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run test:rules
```

Set `STUDYFORGE_CHROMIUM` to the executable path to use system Chromium. Rules tests require Java 21 and access to download the Firestore emulator on the first run.

See [Firebase setup](docs/FIREBASE_SETUP.md), [deployment](docs/DEPLOYMENT.md), [architecture](docs/ARCHITECTURE.md), and the [implementation status](docs/IMPLEMENTATION.md).

For a detailed guide to current workflows and their limits, see the [feature guide](docs/FEATURES.md).
