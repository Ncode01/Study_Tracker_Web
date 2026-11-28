# StudyForge feature guide

StudyForge is a personal study tracker for A/L 2028 Physical Science and AI Olympiad preparation. It records study activity, plans work, and summarizes saved records in one responsive browser app. It does not seed pretend session history or exam dates.

## Start using the app

Open the app and choose **Local demo** to store records in this browser, or configure Firebase and sign in with the approved Google account for cloud storage. Local demo data and cloud data are separate. A fresh workspace contains editable subject and category names, but no completed study activity.

The sidebar links to Overview, Focus timer, Planner, Tasks, Study history, Analytics, both academic tracks, Problem tracker, Assessments, Mistake bank, Notes, Flashcards, Exams & events, Goals, and Settings. The sidebar can collapse on desktop and becomes a drawer on narrow screens. Theme choices are dark, light, and system, and persist in the browser.

## Overview dashboard

The Overview page summarizes saved records:
- Focus time today and this week, consecutive study days, and total saved sessions.
- Daily goal progress when a daily study goal exists.
- A seven-day activity chart and twelve-week consistency grid.
- Focus-time totals for A/L and AI Olympiads.
- Today's planned blocks, pending tasks, upcoming events, and recent sessions.
- Quick actions to start a focus session or add a task.

Empty data is shown as empty states. Values update after a record saves. The dashboard does not estimate mastery or infer unrecorded study.

## Academic tracks

### A/L 2028

The A/L workspace starts with four editable categories: Pure Mathematics, Applied Mathematics, Physics, and Chemistry. Each category opens its own syllabus and record summaries. Pure and Applied Mathematics are counted independently. Combined Mathematics time is their derived total.

You can create and rename subjects, then build an editable syllabus tree. Topics have a title, optional description, parent, display order, estimated minutes, status, mastery, difficulty, revision date, and reference link. Nesting supports up to 12 levels. Expand or collapse branches, search by title, filter by status, and inspect each topic's linked study time. Topic actions let you add a child topic, start its timer, add a linked note, schedule a revision task, edit it, or delete it with its descendants after confirmation.

Syllabus import and export use versioned JSON. Imports are checked for parent links, subject references, cycles, depth, and duplicate IDs before you confirm. The workspace also summarizes focus time, completed leaf topics, weaker/revision topics, assessment history, tasks, notes, mistakes, and upcoming events.

### AI Olympiads

The AI workspace starts with editable categories for Python programming, Algorithms, Mathematics for AI, Probability and statistics, Machine learning fundamentals, AI concepts, Problem-solving, and Mock examinations.

Problem tracking lets you create problems with source, URL, category, difficulty, status, description, notes, and review date. Log multiple attempts with outcome, duration, date, notes, error category, and optional score. Problem views can filter unresolved work and problems whose review date is due. Each problem shows its attempt history and can create a review task. Summary figures count unique problems attempted and solved, successful attempts, and the percentage of successful attempts.

## Focus timer

The timer can run as a stopwatch, countdown, or Pomodoro session. Configure its track, category, optional topic and task, goal, focus duration, and break duration. Start, pause, resume, reset before starting, finish and save, or discard an unsaved session after confirmation. The focus page supports browser fullscreen.

Elapsed time uses the browser's monotonic clock while active rather than counting interval ticks. The active timer state is stored locally across navigation and reload. If a running timer is recovered after reload, StudyForge asks whether to include the uncertain wall-clock gap. Pause positions and focus segments are not saved individually.

Finishing creates one session record with its track, subject, optional topic/task/planned block, time range, focus seconds, paused seconds, timer mode, optional rating, and notes. The timer uses a stable ID to prevent duplicate records on retry. Completed timer records are checked for overlapping time windows. Countdown completion pauses for the user to save or resume. Pomodoro records its short breaks as paused time.

The timer remains a local browser state even when the study session is stored in Firestore.

## Study history

Study history lists saved timer sessions and lets you add manual entries. Filter by track, category, and day, week, or month. Entries distinguish timer modes from manual records and show the focus duration and notes. Export the current filtered session list to CSV. Sessions crossing midnight are apportioned across Colombo calendar days for daily totals.

Overlapping session time ranges are rejected to prevent totals from double-counting. When dividing a multi-day session into daily totals, the app apportions focus time proportionally across its recorded start-to-end interval because it does not retain a detailed list of active and paused segments.

## Planner and tasks

Planner is a date-based agenda. Add a block with date, start time, duration, track, category, optional topic, and linked task. Agenda views support a selected day or week. Each block shows planned minutes and focus time from sessions linked to that block. Start a timer from a block to carry its category, task, and duration into the timer.

Tasks have title, description, track, category, optional topic, priority, due date, and estimated minutes. Views include all, today, upcoming, overdue, and completed, with track, category, and priority filters. Mark a task complete or reopen it. Syllabus topics, problem records, and mistakes can create linked revision tasks.

A month grid and recurring task rules are not currently included.

## Exams, assessments, and mistakes

### Exams and events

Create events for tests, exams, competition rounds, or practice competitions. Store a title, track, date, optional time, description, category, priority, and notes. The event list shows the date and a countdown in days. No official exam or competition dates are prefilled.

### Assessments

Record repeated attempts without overwriting earlier results. Assessment records include title, track, category, date, source, optional paper year, score, maximum, optional duration, and notes. Scores must be nonnegative and cannot exceed the maximum. The assessment page exports CSV and charts saved percentage results over time. AI assessment forms also include correct, incorrect, and unanswered counts.

### Mistake bank

Store a mistake with track, category/topic, source, question reference, type, description, root cause, correct approach, and next retest date. Types include conceptual, calculation, careless, wrong method, time management, incomplete solution, forgotten theory, programming logic, syntax, and other.

Record retest attempts as “Needs practice” or “Solved independently.” Viewing an answer does not resolve a mistake. The most recent retest outcome determines whether the entry is displayed as resolved. Each entry can create a retest task. Deleting a mistake requires confirmation.

## Notes, flashcards, and goals

### Notes

Create and edit Markdown notes associated with a track, category, or topic. Notes can be pinned, searched, and optionally linked to an external reference URL. Raw HTML is not enabled in Markdown rendering. Draft text is saved to this browser while editing; choose Save to persist the note as a workspace record. Notes do not support file or image uploads.

### Flashcards

Create decks and front/back cards, associated with a track, category, or topic. Open a deck to review cards whose next due date has arrived. Flip to reveal the answer and grade recall as Again, Hard, Good, or Easy. Review history records the grade and next due date.

Scheduling uses a simple SM-2-style method, not FSRS. Grades under 3 reset the repetition count. Successful reviews use 1-day and 6-day intervals for the first repetitions, then multiply the preceding interval by the prior ease factor, with an ease floor of 1.3.

### Goals

Create goals for daily or weekly study minutes, subject study time, topic completion, task completion, problems solved, or assessment count. Progress is computed from matching saved records. A time target measures recorded focus time and does not claim subject mastery.

## Analytics

Analytics uses the saved session, planner, assessment, and problem-attempt records. Select all tracks or one track, then a seven- or thirty-day range. The page shows focus time, planned time, study streak, daily focus bars, time by category, consistency, assessment score trends, and problem attempt success. Score trends use each assessment's percentage. Problem success rate uses solved attempts divided by all attempts; unique solved problems are counted separately.

Date boundaries and study-day labels use Asia/Colombo. Weeks start Monday. Empty charts explain when records are needed.

## Data, privacy, and backups

Local demo records are stored in IndexedDB in this browser. Clearing browser storage can remove them. Export a JSON backup periodically and keep it somewhere outside the browser. Backup files have a version and validated record schema. Import previews the count of new records and duplicates. Existing IDs are skipped, and malformed records or invalid syllabus links are rejected. Confirm import to write new records. Study sessions with overlapping time ranges are rejected.

Cloud mode requires Firebase web configuration, Google Authentication, Firestore, and a configured owner UID. Only that UID may access the `/users/{uid}/records/{recordId}` documents under the provided Firestore rules. The UI reports browser online/offline state, which does not guarantee that a cloud write has synchronized. Firestore records and local demo records do not merge automatically.

## Current setup and verification

The repository includes Firebase Hosting SPA configuration, Firestore rules and indexes, environment-variable template, and a guarded deployment script. Live deployment, live Google sign-in, and cloud writes need a configured Firebase project and owner UID. Follow [Firebase setup](FIREBASE_SETUP.md) and [deployment](DEPLOYMENT.md).

Development and verification commands are in the [README](../README.md). The implementation has unit tests, browser workflow tests, Firestore emulator rules tests, linting, TypeScript checks, and a production build.

## Current limits

The app does not include a month calendar, recurring tasks, drag-and-drop planning, multi-device synchronization for Local demo data, automatic local-to-cloud migration, an online judge, remote competition data, uploads, keyboard-driven flashcard review, or advanced syllabus mastery and revision-gap analytics. Cloud data loading reads records in bounded pages at startup, and edits made in another browser tab require a reload to refresh the current snapshot.

