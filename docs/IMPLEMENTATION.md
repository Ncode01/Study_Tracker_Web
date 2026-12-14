# Implementation

StudyForge A/L 2.0 uses the existing Firebase Spark project, owner-only password accounts, and strict TypeScript web checkout. The five destinations are Today, Syllabus, Focus, Progress, and Settings. Previous URLs redirect to the corresponding view or the legacy archive.

The syllabus supports independent School and Class records, attendance and catch-up, explicit exam scope and certainty, contextual notes and mistakes, and optional starter outlines. The 2017-based starter data includes practical, editable subdivisions and source links. Exam scope and study history are entered by the user.

Focus sessions have stable IDs and frozen finish drafts. Topic reviews use a sequence-checked transaction. Backups support versions 1 and 2, and preserve historical AI Olympiads and flashcards. See [architecture](ARCHITECTURE.md) for transaction, offline, and cross-device overlap details.

## Local verification

Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. The rules and browser suites use the Firebase emulators and require Java 21. The browser suite uses Playwright Chromium or `STUDYFORGE_CHROMIUM` and provisions disposable fixtures for both accounts.

## Deployment

Hosting uses the existing `studyforge-web-spyem6` Spark project. See [deployment](DEPLOYMENT.md) for its guarded workflow and prerequisites.

## Phase 2 verification

Run the rules and browser suites sequentially. They use the demo Firebase project, Firestore on 8180 and Auth on 9099 for browser tests. Set STUDYFORGE_CHROMIUM to an installed Chromium executable if needed. The paper layout test writes viewport captures and a monthly printout under test-results. These files contain emulator fixtures only.

Ship the updated owner-configured rules alongside the UI. Backup version 2 remains current and version 1 is still accepted. Older clients may reject new planner records or drop optional fields. Export a backup before switching versions.

## Phase 3 verification

The browser suite generates a disposable 577-leaf hierarchy with repeated chapters and four tentative exams. It checks saved IDs and links in an exported backup after search, inline edits, planning, focus, review and offline recovery. The populated runs use desktop light and mobile dark, plus keyboard and timer checks at laptop and narrow phone widths. The layout suite checks both themes at all four widths. Give the Firestore emulator time to sync after a reload before comparing exports.
