# Product & Features

StudyForge (branded **Trululu** in the personal notebook experience) is a personal academic operating system for Sri Lankan GCE A/L 2028 Physical Science learners (`Pure Mathematics`, `Applied Mathematics`, `Physics`, `Chemistry`). `Combined Mathematics` is a reporting group over Pure and Applied, not a fifth subject.

## Core Product Principles

- **Enter a fact once:** Today, Studies/Syllabus, Planner, Focus, and Notebook read from shared canonical records rather than competing copies.
- **Planned work ≠ actual work:** Dates, estimates, routine windows, and tasks are intentions. Attendance, focus time, review outcomes, and marks are evidence only when recorded.
- **Never invent evidence:** Suggestions may highlight gaps or uncertainty, but the app never fabricates study time, attendance, marks, mastery, or syllabus completion.
- **Independent study is primary:** School and tuition coverage explain context and catch-up needs while independent study drives readiness, streaks, and targets.
- **Personal notebook feel:** Warm, calm, paper-inspired UI with clear next actions instead of generic SaaS dashboards.
- **Owner-isolated & zero cost:** Two provisioned password accounts (`nadula`, `hesara`) on Firebase Spark. No runtime paid AI services.

## Accounts & Profiles

- **`nadula`** (`nadula@studyforge.example`): Enables the full **Trululu** profile on Web (default light theme, `Planner`, `NotebookIntelligence` at `/progress`, personal routine defaults in Settings) and full Android workspace.
- **`hesara`** (`hesara@studyforge.example`): Isolated workspace on the same Firebase project with standard Web Analytics/Progress views (`src/dashboard.tsx`) and without Nadula's personal routine defaults.
- **Local offline mode (Android only):** Starts cleanly with the 4 canonical A/L subjects and an empty syllabus when Firebase defines are omitted.

## Current Feature Inventory

### Today & Focus
- **Today** (`/` on Web; `Today` tab on Android): Actual independent focus, unfinished study, recorded coverage gaps, inline tactile review date filter pills (`All due`, `Overdue`, `Due today`, `Upcoming`), always-reachable `#deadlines` (add, edit, and delete deadlines), prioritized next action (`TodayLead` with smooth subject-picker launch and `Dismiss suggestion`), and live daily agenda.
- **Focus Studio** (`/timer` on Web; `Focus` tab on Android): Stopwatch, Countdown, and Pomodoro modes with pause/resume, Pomodoro break duration stepper (`1..60` min) plus `Take break` / `Skip break`, live context bar editing for unlocked sessions (and locked indicator when tied to a plan/work), persisted active `TimerInterval` segments, reload/crash recovery, and a frozen finish draft offering `Resume studying`, editable notes (including offline pre-save), and tactile recall outcome buttons (`Forgot`, `Struggled`, `Confident`) so retries preserve elapsed time. Ordinary finish saves study sessions; revision finish saves the session + review event + schedule atomically. On Web, `src/timer-ownership.ts` uses the Web Locks API for best-effort multi-tab ownership. On Android, the timer displays a live dot on the bottom nav and prompts before replacing an active session.

### Studies / Syllabus & Academic Journey
- **Web (`/syllabus/:subject?`):** Search across a subject, filter by grade/term, inline learning-status updates (`Not started`, `Learning`, `Practicing`, `Confident`), lined study notes, lesson recording (School vs Tuition; Attended / Missed / Unknown; up to 300 topics), exam scopes (Unknown / Tentative / Confirmed; up to 500 topics), spaced review enrollment & outcome correction, full mistake create/edit/delete & retest attempt create/edit/delete in `TopicDetail`, paper results with edit/delete/retest planning, split primary study CTA, chapter-up-to-here selection, and archiving.
- **Android (`Studies` tab):** Lean 2-tab mobile workspace (`Syllabus`, `Classes`) featuring a continuous vertical hierarchy timeline, undo coverage, exam scope editing, and school/tuition attendance tracking (school absences never trigger recovery nagging).
- **Academic Journey (`/syllabus/journey` on Web; `JourneyScreen` on Android):** Interactive NIE A/L 2017 curriculum atlas and prerequisite dependency map with live zoom percentage readout, searchable jump picker with quick clear, and minimap. Explorable catalog concepts never auto-create learner topics or mastery records. See [curriculum-and-journey.md](curriculum-and-journey.md).

### Planner & Commitments
- **Web (`/planner`, Nadula profile):** All 5 views directly reachable in the toolbar switcher (`Day`, `Week`, `Ribbon`, `Month`, `Milestones`), dismissible `+` Add menu (`Study`, `Commitment`, `Recurring academic commitment`, `Milestone`), live current-time red indicator line on both the horizontal daily time rail and vertical agenda rail, recurring commitments & occurrences, confirmed daily availability (`plannerDay`), personal routine defaults & date-type overrides (`school`, `absent`, `holiday`, `free`, `rest`, `custom`), explicit Replan preview with transactional apply (up to 100 changes).
- **Android (`Planner` tab):** `PlannerWeekStrip` + deduplicated Day/Week hour-grid timeline (`planner_timeline.dart`) with drag-and-drop rescheduling, live current-time red line, conflict indicators, and `ClassCheckInSheet` triggered by weekly `Asia/Colombo` post-class/school attendance notifications (`ClassNotificationService`).

### Navigation Shell
- **Web:** Sticky Field Press paper-grid sidebar on desktop (`Binding` for Nadula, collapsible `.sidebar` + frosted `.topbar` for Hesara) and **5-tab floating bottom dock** (`Today`, `Studies`, `Focus`, `Planner`, `Notebook`) on mobile (`<=760px`) with a live pulsing running-timer indicator dot on `Focus`, plus tactile `.sf-tabs` navigation with `aria-current="page"` across Progress views.
- **Android:** **5-tab bottom nav** (`Today`, `Studies`, `Focus`, `Planner`, `Notebook`) with live running-timer indicator dot.

### Notebook, Progress & Papers
- **Web (`/progress`):** `NotebookIntelligence` (6 URL-backed tabs: `journal`, `coverage`, `catch-up`, `performance`, `revision`, `papers`) for the pilot profile with clickable bar charts, accessible `aria-current` Study Calendar heatmap cells, and `TodayPaceChart`; `?tab=history` and non-pilot profiles render `Analytics`/`Records` (CSV exports for history and assessments) inside a unified Progress shell.
- **Android (`Notebook` tab):** Matching 6 tabs with flat `analytics_charts.dart` visualizations, live 1-minute tick on `journal`, study square unit toggle (`15`/`30`/`60`m), range & subject filters, what-if extra daily minutes slider for catch-up projections, and export/share via `share_plus`.
- **Legacy archive:** Historical `ai-olympiads` records, flashcards, and goals remain preserved in Backup v3 and read-only Settings archive on Web without cluttering active screens.

### Settings & Backups
- Theme (dark/light/system), daily study target, review budget, review estimates, spaced intervals (`[1, 3, 7, 14, 30, 60, 90]` default, strictly increasing, max 365 days), class tracking toggles, inline editable list of recurring commitments in `#timetable`, aligned weekday personal routine controls (Nadula), password visibility toggle on Sign-In, and JSON **Backup v3** export/preview/restore/merge (also accepts legacy v1 and v2).

## Legacy Web Routes

Old routes in `src/main.tsx` redirect cleanly to their modern destinations (`/track/al-2028/:subject?` → `/syllabus/:subject?`, `/tasks`/`/events` → Today, `/history`/`/analytics`/`/assessments` → Progress, `/mistakes`/`/notes` → Syllabus, `/goals`/`/track/ai-olympiads/*`/`/problems`/`/flashcards/*` → Settings archive).
