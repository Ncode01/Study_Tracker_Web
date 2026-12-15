# Interaction Perfection progress

## 1. Lesson changes and queue reliability

- Added dated attendance and topic-only corrections. Shared lessons retain all unselected topics, their catch-up flags and original notes. New topic/day records have deterministic IDs.
- Extended MarkQueue with lesson projection, shared-record ordering, field-specific catch-up updates and confirmed individual Undo. Attendance corrections require explicit review and have no destructive Undo.
- Passed typecheck and all 10 marks unit tests, including date validation, shared history, overlapping Undo and concurrent catch-up changes.
- Next work covers row controls, lesson history, bulk actions, conflict feedback and browser verification.

## 2. Individual Academic Ink controls

- Added visible Ink disclosures for School, Class and Me, an anchored dated form, topic history, correction previews, catch-up selection and reversal. Historical coverage now opens history even when a quick mark also exists.
- Added a focused Playwright filter and emulator test for keyboard use, correction of shared attendance, catch-up, Undo, learning states and persisted revision data.
- Typecheck and the new browser scenario passed. The existing chapter scenario exposed a stale topic baseline when planning immediately after learning. Updated that preview to capture pending learning and removed an unused import flagged by lint.
- Next work covers bulk menus, the chapter scenario rerun, conflict feedback and final checks.

## 3. Bulk controls and selection

- Reused the row commands for School, Class and Me. Added exact lesson selection for bulk catch-up, explicit quick removal previews and hidden/skipped counts. Exam commands use the existing scope logic.
- Kept temporary selections per subject in the signed-in workspace. Planning after a learning mark now uses the projected learning baseline.
- Six focused emulator browser tests passed, including the chapter rerun, quick reversal, shared correction, bulk Class operations, concurrency and retry, exam reapply, opt-in, and the large book at four viewport widths.
- Next work covers stale Undo and recovery details, plus final typecheck, lint, unit tests, build and release.

## 4. Conflict recovery and shared catch-up behavior

- Guarded Undo against later changes before projecting it. Kept repository preconditions for races, added latest-vs-requested details and explicit discard, and allowed deliberate reapplication of learning changes to current topics. Conflicting historical edits require reviewing history again.
- Routed notebook detail catch-up through the same queue and lesson picker. Added tests for a stale Undo and per-topic eligibility on a shared absence.
- Typecheck and lint passed. All 41 unit tests passed. Remaining work is the production build, focused browser rerun and Hosting deployment.

## Release checkpoint

- Nine distinct focused Chromium scenarios passed across two emulator runs. The final run also covered signed-in account isolation, existing lesson entry and repurposed quick records with a concurrent review.
- Production build passed with a Vite chunk-size warning. Pushed implementation d7b474c to main and deployed Hosting only to https://studyforge-web-spyem6.web.app. The live /syllabus route returned HTTP 200 and matched the built entry bundle.
- No rule, index, authentication, plan or curriculum changes. Historical corrections use explicit confirmation, with subsequent edits available in lesson history. Offline writes require reconnecting and pending changes require keeping the tab open.
- Phase 1 complete. Remaining release sections are outside this checkpoint.

## Complete exam actions and consolidate curriculum tools

Added an included-topic list, scope-preserving metadata editor, archive and history actions. Kept the original exam baseline during edits and moved lesson entry outside the exam controls. Removed duplicate curriculum groups.

Typecheck and 12 marks tests passed. Next package covers revision and planning.

## Connect revision cells, study sessions and planning presets

Added direct schedule, start, record, history, latest correction and eligible enrollment reversal. Reused the revision transactions and timer. Added suggested purposes, active session context, date and length shortcuts and total duration for separate per-topic tasks.

Typecheck and lint passed. Next package covers note reliability and contextual records.

## Unify topic notes, practice and assessment records

Quick notes now save after 1.2 seconds of idle editing, retain account-scoped drafts across switches and show conflicts. In-flight saves preserve later typing. Added linked notes, resources, practice attempts, safe note deletion and contextual access to the existing assessment editor. Review estimates moved to Revision.

Typecheck, lint and two draft tests passed. Next work covers chapter search, filters and responsive controls.

## Add chapter search, study filters and accessible Ink menus

Added ranked cross-subject chapter and topic results with keyboard selection, filter chips for missed, due and unfinished topics, and selection limited to visible ranges while filtering. Kept hidden selections visible in the count. Added notebook popover headings and mounted menu items only while open.

Typecheck and lint passed. Focused emulator checks for the combined interactions are in progress.

## Open the planned day and finish Studies keyboard and curriculum controls

Added links to the saved task’s day for individual and bulk plans, chapter curriculum information using actual references, and native dialog focus restoration. The task model stores one topic, so bulk plans intentionally create separate tasks. Autosave pauses on navigation and restores unfinished drafts on return.

Typecheck, lint, 43 unit tests and production build passed. Vite warned about the bundle size. Seven focused emulator browser scenarios passed before the final Planner link and focus refinements. Full release-wide visual verification remains deferred. Next check if continuing is a full populated browser pass including practice, retests, late acknowledgements and linked Planner dates.
