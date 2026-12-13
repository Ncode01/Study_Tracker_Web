# Implementation

StudyForge A/L 2.0 uses the existing Firebase Spark project, owner-only password accounts, and strict TypeScript web checkout. The five destinations are Today, Syllabus, Focus, Progress, and Settings. Previous URLs redirect to the corresponding view or the legacy archive.

The syllabus supports independent School and Class records, attendance and catch-up, explicit exam scope and certainty, contextual notes and mistakes, and optional starter outlines. The 2017-based starter data includes practical, editable subdivisions and source links. Exam scope and study history are entered by the user.

Focus sessions have stable IDs and frozen finish drafts. Topic reviews use a sequence-checked transaction. Backups support versions 1 and 2, and preserve historical AI Olympiads and flashcards. See [architecture](ARCHITECTURE.md) for transaction, offline, and cross-device overlap details.

## Local verification

Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. The rules and browser suites use the Firebase emulators and require Java 21. The browser suite uses Playwright Chromium or `STUDYFORGE_CHROMIUM` and provisions disposable fixtures for both accounts.

## Deployment

Hosting uses the existing `studyforge-web-spyem6` Spark project. See [deployment](DEPLOYMENT.md) for its guarded workflow and prerequisites.
