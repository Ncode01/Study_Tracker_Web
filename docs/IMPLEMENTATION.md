# Implementation

1. Build the React shell and dark study-lab design system.
2. Define validated records and separate IndexedDB/Firebase adapters.
3. Ship academic workspaces, focus timer, log, and planner.
4. Add learning workflows, dashboard, analytics, and backups.
5. Verify local workflows and prepare owner-only Firebase Hosting configuration.

## Current status

| Milestone       | Delivered                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| M1 Foundation   | Routed layout, original crystal artwork, responsive sidebar, bundled fonts, light/dark/system themes                      |
| M2 Storage      | Validated records, editable subject seeds, IndexedDB and authenticated Firestore adapters                                 |
| M3 Academics    | Track and subject views, topic tree editing, scoped syllabus import/export, AI problem attempts                           |
| M4 Focus        | Stopwatch, countdown, Pomodoro, local recovery, manual log, day/week/month filters, planner agenda, CSV                   |
| M5 Learning     | Tasks, events, repeated assessments, mistakes and retests, Markdown notes with local draft autosave, flashcards and goals |
| M6 Reporting    | Persisted dashboard totals, track/subject breakdowns, activity, heatmap, practice statistics and score trends             |
| M7 Firebase     | Google Auth gate, owner-only Firestore rules, persistent cache and bounded request pages                                  |
| M8 Verification | Strict typecheck, lint, Vitest, Playwright, Firestore rules emulator and production build                                 |

### Remaining scope

The planner is a day/week agenda. A month-grid calendar and recurring tasks remain open. Topic reordering uses a numeric display order. The brief's advanced mastery and difficulty distribution charts, revision-gap analytics, formal weak-topic links on assessments and review keyboard shortcuts remain open. Notes save draft text in the browser and publish the record on Save. The UI uses custom components with Tailwind and CSS tokens. Cross-tab edits require reloading the record snapshot, and timer pause positions are not represented as independent segments.

### Deployment

The app is deployed at <https://study-tracker-abdb2.web.app> on the Spark-plan `study-tracker-abdb2` project. Google Sign-In, the owner account, the Mumbai Standard/free-tier Firestore database, owner-only rules, indexes, SPA Hosting rewrites, and response headers are configured. The guarded deploy command publishes Authentication, Firestore rules/indexes, and Hosting together. Local and production builds use the ignored Firebase configuration in `.env.local`; no credentials or study activity are committed.
