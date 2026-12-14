# Trululu craftsmanship release

Based on `6b6e701`. The notebook presentation is for Nadula. Hesara retains the original interface. Tests use synthetic records in the Auth and Firestore emulators. This branch changes no credentials, rules, billing settings, published curriculum, backup format, scheduling rules or planner algorithms.

## Guide to the changes

| Area | Files under `src/` |
| --- | --- |
| Shell, route titles, controls and theme | `main.tsx`, `notebook-ui.tsx`, `notebook.css`, `pilot.ts`, `settings.tsx`, `ink.tsx` |
| Synchronization, preconditions and data projections | `marks.ts`, `mark-feedback.tsx`, `workspace.tsx`, `store.ts`, `equal.ts` |
| Atlas, responsive chapter, actions and history | `pilot-map.tsx`, `study-row.tsx`, `studies.css`, `syllabus.tsx`, `topic-picker.tsx`, `coverage.tsx`, `exams.tsx` |
| Study, planning, note drafts and reviews | `topic-detail.tsx`, `topic-notes.tsx`, `note-drafts.ts` |
| Assessment form, history and chart loading | `assessments.tsx`, `dashboard.tsx`, `charts.tsx` and the root `vite.config.ts` |

Regression coverage is in `tests/marks.test.ts`, `tests/snapshot.test.ts` and `tests/browser/workspace.spec.ts`.

## Everyday interactions

| Task | Actions from an open chapter |
| --- | --- |
| Mark School or Class, flip personal confidence or flag an existing known exam | One click each. Five independent marks take five clicks. |
| Set an exact intermediate state | Open the topic, open Status, choose a state. |
| Open or close a topic | One title click. Marks and selection stay independent. |
| Start the suggested session | One click in the open detail, with the purpose shown. |
| Add a normal task | Open Add to plan and confirm the editable defaults. |
| Save a note | One explicit save after typing. |
| Cover an entire small chapter | Select the chapter and invoke School or Class. Undo appears after confirmation. |

Disabled Class, real lesson history, ambiguous exam scope and larger changes require an explicit decision. A quick observation records unknown attendance as of the current Colombo day. It never creates a review or guesses a lesson date. Weekly results clear the term. Both term tests require one. Older unclassified results retain their identity.

## Data and recovery

- `src/marks.ts` serializes by source and topic, personal topic or exam document. Up to three independent writes run at once. The 64-operation limit and 400-record write limit fail visibly. Pending projections stay out of exports, timers and revision calculations. Both a successful transaction and matching confirmed data are required to finish.
- `src/store.ts` compares captured baselines and verifies existing IDs in transactions. Learning updates patch two fields. A matching retry is idempotent. Exam conflicts display the current version and the intended changes before reapplication. Failed changes can be retried or dismissed. Recheck any later dependent intent if the earlier one is discarded.
- New coverage uses a bounded server query per group of up to 30 topics, then verifies discovered lesson IDs and deterministic targets transactionally. Over 100 matching records per query or over 900 combined IDs stops the operation. This costs extra reads. The Firestore web SDK cannot include the query itself in a transaction. A different device inserting a new historical record under an unseen ID between discovery and commit could leave two observations. The historical record survives. No cross-device uniqueness guarantee is claimed for this case.
- `src/workspace.tsx` holds pending changes in memory for one signed-in account. Wait for Synced before closing the tab. Reload prompts while changes are outstanding. Cached viewing and local timers remain available offline. Reconnect and retry a failed write explicitly. Force-closing a tab can lose unconfirmed intent. Notes use a separate per-user, per-topic tab draft with an in-memory fallback. They never auto-submit on sign-in.
- The single-topic and bulk plan forms wait for the committed task IDs in the confirmed listener snapshot. A transaction response alone can precede the workspace update. This prevents an immediate export after form completion from missing the new task.
- Listener changes update a validated per-subscription cache in document ID order. Metadata alone leaves data references intact. Topic, subject, lesson and preference projections reuse stable references. The full graph is still validated before writes.

## Local performance

The baseline used the audited checkout. The release timing run used the optimized mark path after the listener, queue, layout and bundle changes, before the final plan confirmation and search disclosure refinements. Script bytes are from the final production build. Both used Vite builds in test mode, Auth and Firestore emulators, a 1280 × 900 viewport and the same synthetic book of 576 leaves plus an enrolled leaf. The cloud machine ran Debian Linux on AMD EPYC 9V45 with a two-core CPU quota and headless Chromium 156. The numbers are medians of five consecutive School additions at normal speed and five removals at 4× CPU slowdown with 500 ms added network latency. The two rows of conditions cover different actions.

| Measurement | Audited | Release |
| --- | ---: | ---: |
| Click to changed DOM, normal | 441.1 ms | 7.1 ms |
| Visible change estimate, normal | 445.5 ms | 16.0 ms |
| Click to sync observed, normal | 445.5 ms | 333.1 ms |
| Click to changed DOM, throttled | 1,894.2 ms | 25.7 ms |
| Visible change estimate, throttled | 1,902.9 ms | 35.2 ms |
| Click to sync observed, throttled | 1,902.9 ms | 1,632.3 ms |
| Maximum clicked control movement | 43.5 px | 0 px |
| Sum of layout-shift entries per normal click | 0.026062 | 0.000122 |
| Snapshot documents parsed per addition | 669 | 1 |
| Topic / lesson index rebuilds per addition | 1 / 1 | 0 / 1 |
| Studies component calls per addition | 3 | 4 |
| Initial script and module preloads, minified | 1,830,049 bytes | 1,427,573 bytes |

Temporary instrumentation in isolated copies counted listener parses, index construction and Studies renders. A browser script clicked each control, sampled its position on every animation frame, detected the changed accessible label, then allowed another frame for a paint opportunity. The slowest release samples were 23.4 ms and 43.8 ms respectively. The sync column includes transaction, listener and UI time, sampled through the first frame with the mark settled and shell synced. The baseline loop also waited until the paint sample. Layout-shift sums include recent input. These are local interaction estimates, not field INP or CLS, or isolated React commit timings.

A second optimized run used React’s profiling build around the entire app with five normal-speed additions. Median cumulative render duration per click went from 7.8 to 8.5 ms, with three root commits becoming five. The sum of intervals from each React commit timestamp to the root profiler callback fell from 2.5 to 1.7 ms per click. This approximates the mutation and layout work through that callback and excludes subsequent passive effects.

Presenting pending state adds a Studies render. Stable row props and cached indexes keep its cost small. The charts chunk now loads on demand. Vite still warns about the main and Firestore chunks above 500 kB. Splitting the signed-in workspace further or weakening graph validation would add risk without a demonstrated interaction benefit. No instrumentation ships.

## Verification and screenshot locations

Run from the repository root with the lockfile dependencies, Java 21 and Playwright Chromium available. This run used Node 24 and `STUDYFORGE_CHROMIUM=/usr/bin/chromium`. All browser fixtures target `demo-studyforge`.

- `npm run typecheck`, `npm run lint` and `npm run build` completed.
- `npm test` passed 36 tests in eight files. `npm run test:rules` passed five tests, including denied cross-account access.
- `STUDYFORGE_CHROMIUM=/usr/bin/chromium npm run test:e2e` passed all 21 tests. The delayed-commit test held writes for 1.1 seconds, checked five simultaneous pending marks and unchanged table bounds, navigated away and back, injected a rejected commit, retried and checked the exported records. Other checks cover repeated writes, converted lessons, explicit exam reapplication, offline refusal, multi-tab reviews, user isolation and immediate export after planning. Lost acknowledgement and mid-write disconnection were simulated at the queue boundary. Reload protection was checked by dispatching the cancelable browser event.
- The targeted Firefox 159 reflow and assessment tests passed. Firefox logged a Firestore SDK local-storage removal exception on page teardown. The tests could still reload records, export data and restore the note and caret. Investigate SDK shutdown on a real Firefox installation before making a broader compatibility claim.
- The keyboard checks cover names, roles, focus, arrows, typeahead, Enter, Escape, mixed selection and draft continuity. Forced colors and reduced motion were emulated. No Windows Edge, physical touch device or spoken screen-reader session was available. This is not a WCAG certification.

The browser suite writes full PNGs under `test-results/`, which Playwright replaces on its next run. The groups below identify the generated subdirectories.

| Directory pattern | States |
| --- | --- |
| `workspace-Studies-reflow-*` | Light and dark at 1920 × 1080, 1440 × 900, 1280 × 900, 1280 × 720, 1024 × 768, 768 × 1024, 390 × 844, 320 × 780 and 640 × 450. Includes long Sinhala and English text, status, exam picker, mobile contents, inline note and forced colors. |
| `workspace-large-study-*` | Selected topic, multiple widths and themes, range and bulk selection |
| `workspace-concurrent-marks-*` | Five pending marks and a failed change with recovery controls |
| `workspace-results-notebook-*` | Weekly form on a narrow screen, term form and results history |
| `workspace-search-preserves-*` | Editable single-topic plan |
| `workspace-creates-syllabus-*` | Empty syllabus |
| `workspace-paper-layouts-*` | Pilot shell and print regression captures |

## Browser review

These compressed captures show synthetic data in the running application. In a separate optimized Chromium run, the browser profile zoom was set to 200% at 1280 × 900. The resulting layout viewport was 640 × 450 CSS pixels, device pixel ratio 2, and document width 640 pixels.

[Default chapter](craftsmanship/light-1280x900.webp) · [Dark inspector and status list](craftsmanship/status.webp) · [Phone](craftsmanship/light-390x844.webp) · [200% zoom](craftsmanship/zoom-200.webp) · [Five pending marks](craftsmanship/pending.webp) · [Recovery controls](craftsmanship/failed.webp) · [Plan a topic](craftsmanship/topic-plan.webp) · [Weekly paper at 320 px](craftsmanship/weekly-mobile.webp)

![The two-pane study workspace at 1280 × 900](craftsmanship/light-1280x900.webp)

![Topic details and the open status selector in dark mode](craftsmanship/status.webp)
