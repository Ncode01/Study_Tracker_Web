# Notebook & Analytics

Notebook unifies **Journal**, **Coverage**, **Catch-up**, **Performance**, **Revision**, and **Papers** on both Web (`src/notebook-intelligence.tsx`) and Android (`apps/android/lib/screens/notebook_screen.dart`). All views compute projections directly from the single canonical records collection — zero fabricated metrics and no saved chart totals.

## Shared Measurement Rules

- **Weighted leaves:** Stable Journey concept keys with NIE 2017 period allocations (see [curriculum-and-journey.md](curriculum-and-journey.md)). `Combined Mathematics` is the union of Pure and Applied subjects.
- **Independent readiness:** `Practicing` or `Confident`. School and tuition coverage come from dated taught scope (`lesson.topicIds`), independent of attendance. Tuition can be filtered by commitment series.
- **Catch-up debt:** Weighted set difference between taught union and currently ready/caught-up/dismissed topics (never double-counted).
- **Revision rounds:** `Confident` counts as a qualifying recall outcome per round; `Learned` is enrollment; `Struggled` and `Forgot` remain attempt evidence.
- **Time attribution:** Uses exact interval clipping & overlap deduplication from [data-model.md](data-model.md). Attribution requires single-concept `Learning` sessions with ≥5 minutes in a reliable bucket; multi-concept or unmatched time is shown separately.

## Web: `NotebookIntelligence` (`src/notebook-*.ts`, `src/journal-analytics.ts`)

- **URL-backed state:** Subject, curriculum scope, historical range (capped at 366 days), tuition source, and target selection.
- **Journal parity charts (`src/journal-analytics.ts`):**
  - **Personal stats strip:** All-time current & best study streak, non-rest daily target hit rate, focus purity (excluding `Manual`), and plan adherence %.
  - **Today's pace & projection:** Cumulative independent study across the Colombo window (with live active timer preview + pulsing `STUDYING`/`LIVE` badge), current-pace projection, needed-pace line, and invariant `Best day` & completed-day `Avg day` curves.
  - **Planned vs reality** with adherence % subtitle, **Daily study by subject** (including temporary `AI Olympiad` when hours > 0), and **Academic time breakdown** (stacked classification chart + rounded load split bar).
- **Catch-up slider & `caughtUpDates`:** Paired range slider (`0–180m`, step 15) + numeric input for extra daily minutes and per-range `caughtUpDates` tally in `src/notebook-catch-up.tsx`.
- **Historical evidence (`learningEvidence`, `learningBaseline`):**
  - Captures one owner-scoped baseline snapshot (`learningBaseline`) when historical tracking starts (zero completion credit).
  - Meaningful topic learning transitions save atomically with topic mutations across Studies, Focus, enrollment, and archive (`learningEvidence`).
  - Pre-baseline learning velocity and same-day class-vs-learning ordering remain explicitly `unknown`.
- **Targets & deterministic forecasts (`src/notebook-targets.ts`):**
  - Immutable versioned `academicTarget` definitions storing leaf scope, weights, deadline (≤366 days), required readiness %, revision rounds, initial observed state, and dated capacity plan.
  - Editing/archiving appends a new revision rather than mutating history.
  - Provisional defaults: `0.75` independent learning hrs/period and `0.25` revision hrs/period (editable with overrides). Calibration kicks in after ≥3 matching days of attributable data.
  - Deterministic `confirmed-budget` and `additional-time` scenarios cap daily work by usable Planner capacity (`plannerDay` windows, exceptions, commitments, travel, rest, budget, recorded time today). Forecasts do not claim statistical probability or reserve hypothetical slots.
  - Proposals preview dated entries and write through the canonical Journey/Planner transaction (`agenda-0` guard).
- **Chart conventions:** Recharts animations disabled; legends toggle series; disclosure tables expose exact values for keyboard/touch users. Overlapping dimensions use separate tracks/grouped bars; disjoint categories use stacks.

## Android: Journal & Catch-Up Analytics (`curriculum_analytics.dart`)

Flat native Flutter charts (`apps/android/lib/theme/analytics_charts.dart`) with tap/drag crosshair inspection, 1-minute live foreground tick on `Journal`, and layered paper-depth UI (`paper_widgets.dart`):

- **Study square ledger:** Daily stacked subject squares (Combined Maths, Physics, Chemistry) with `15`/`30`/`60` min unit toggle.
- **Personal stats strip:** All-time current & best study streak, non-rest daily target hit rate, focus purity (`seconds / (seconds + paused)`, excluding `Manual`), and planned-vs-actual adherence %.
- **Today's pace & projection (`TodayPaceAnalytics`):** Cumulative independent study hours across the Colombo window (`intervals[]` when available, else proportional density), dotted current-pace projection, dashed needed-pace line to hit `plannerDay.focusBudgetMinutes ?? preferences.dailyTargetMinutes`, and horizontal best-day / avg-active-day / daily-goal reference lines. **Best day** stays invariant across day selection (true peak `<= today`, latest date breaks ties), and **Average day** excludes an incomplete `today` when completed active days exist.
- **Planned vs reality (`JournalRangeAnalytics`):** Scheduled Planner durations (`slotMinutes ?? minutes`) vs recorded independent hours across the active range.
- **Academic time breakdown:** `StackedAreaAnalyticsChart` + `StackedSegmentBar` stacking `independent-study`, `formal-class`, and `supervised-paper` hours.
- **Catch-up analytics (`CatchUpAnalytics`):**
  - Deducts caught-up, dismissed, and attended topics immediately without double-counting.
  - Uses optional `lesson.caughtUpDates` (`Map<topicId, YYYY-MM-DD>`) so burndown drops occur on the real catch-up date (legacy undated `caughtUpTopicIds` fall back to `today`).
  - Interactive what-if extra daily minutes slider projects completion pace.
  - Diagnostic logging emits `[CatchUpTrace]` messages via `debugPrint` only.

## Known Analytics Limits

- Forecasts are deterministic from one observation window — they do not output confidence intervals or predict future teacher coverage.
- Sparse evidence, out-of-band imports, same-day event ordering, legacy untracked states, and unknown lesson sources limit historical precision.
- Detailed prerequisite research and later-unit competency weight splits remain incomplete.
