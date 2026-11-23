# Architecture

React, strict TypeScript, React Router and Vite serve a static SPA. Theme tokens style the dashboard and editor across dark, light and system preferences. React Hook Form and Zod handle form input, Recharts renders analysis, and Zustand stores the active timer locally. Markdown renders without raw HTML. Note image rendering is disabled.

## Storage

IndexedDB and Firestore implement a shared repository interface. Records are individually keyed under `users/{uid}/records/{id}`, with a typed discriminator, timestamps and references. The app reads Firestore in 300-record pages on workspace open, then reuses the loaded snapshot for dashboard calculations. This has a startup cost that grows with the history. The browser can cache Firestore data on trusted devices. The online indicator reports browser connectivity and does not confirm synchronization.

Local data and Firebase data are separate. To transfer records, export from Settings, sign in to the destination workspace, choose the backup and confirm the preview. Existing IDs are skipped. Firestore imports larger than 400 writes run in successive batches, so a failure may leave an imported prefix. Reload and preview the file again before retrying. Store periodic exports outside the browser.

## Study calculations

- Days use Asia/Colombo, weeks start Monday, and date-only events are compared as local calendar dates.
- Pure and Applied Mathematics are independent subjects. Combined Mathematics adds their two totals.
- Syllabus completion counts leaf topics. Status on a parent never adds a second completed unit. Trees permit up to 12 levels.
- A session stores focus seconds and paused seconds. Overlapping time windows are rejected, including on import. Multi-day focus is apportioned by the portion of the recorded interval within each local day because individual focus and pause segments are not stored.
- Active intervals use the monotonic clock. Visibility and page-exit checkpoints persist confirmed focus. A still-running timer reopened after reload asks whether to include the wall-clock gap. A paused timer resumes on explicit input. A stable session ID makes retries idempotent at the record level.
- Assessment percentage is score divided by maximum. Problem success rate divides solved attempts by all attempts. Unique solved problems use distinct IDs. The latest dated independent retest determines whether a mistake is resolved.
- Flashcard scheduling uses SM-2-style ease adjustment with a 1.3 floor. A grade below 3 resets repetitions and schedules one day. The first two successful reviews schedule one and six days, then the previous interval is multiplied by the prior ease.
