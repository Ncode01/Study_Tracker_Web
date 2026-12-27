# Notebook Intelligence

Notebook brings the Journal, Coverage, Catch-up, Performance, Revision and Papers into one route. Subject, curriculum, historical range, tuition source and target selections are URL state. Grade and term scope select material independently of the date filter. The Papers tab keeps the existing assessment workflow, and Journal retains day evidence, study squares, and the print layout.

## Curriculum weights and evidence

- Stable Journey concept keys are the weighted leaves. The source, parent allocation, original published value, effective share, allocation method, curriculum version and weight version travel together in the static catalog projection. Combined Mathematics is the union of Pure and Applied subjects.
- The release uses the 2017 NIE [Physics syllabus, unit table and detailed competencies](https://nie.lk/pdffiles/tg/AL_Syl%20Physics2017.pdf#page=7), [Chemistry syllabus, unit table and detailed competencies](https://nie.lk/pdffiles/tg/eALSyl%20Chemistry.pdf#page=7), and [Combined Mathematics term table](https://nie.lk/pdffiles/tg/eALSyl%20ComMaths.pdf#page=15). Term membership follows the [Term 2 Journey inventory](JOURNEY_TERM2_INVENTORY.md).
- Physics 2.7 uses the 12-period residual of the Mechanics unit, with scope corroborated by the [Grade 12 Physics teacher guide](https://nie.lk/pdffiles/tg/eGr12TG%20Physics.pdf#page=31). Chemistry atomic structure lists 35 unit periods and 33 in the detailed competency rows. The projection scales those rows proportionally to conserve 35, retaining each original row value. Applied Mathematics Term 1 uses the detailed 14 and 11 period rows, which sum to 25. The summary table gives 24.
- Equal concept shares are provisional subdivisions of the cited allocation. Later science scope uses published unit totals where the competency split has not been reconciled. The full A/L option shows the available catalog, including documented scope gaps. Unknown weights remain explicit and targets containing them require reconciliation.
- Independent readiness means Practicing or Confident. School and tuition come from dated taught scope, independent of attendance. Tuition unions by concept and can be filtered by commitment series. These dimensions overlap and use separate series. Catch-up debt is the weighted set difference between the taught union and currently ready concepts.
- Confident is the qualifying recall outcome for each revision round. Learned is enrollment. Struggled and Forgot remain attempt evidence. First/later round debt and due/overdue reviews use separate measures. Classroom readiness shows same-subject graph paths and open research from known class scope.

## History and time attribution

A captured baseline records the ready curriculum keys observed at capture time. It carries no completion credit. Meaningful personal learning transitions save atomically with the topic mutation across Studies, Focus, review enrollment, and topic archive. A matching Focus session ID is retained when available. Identical saves and Focus retries produce no extra transitions. Imports restore existing evidence without creating artificial credit. If the current scope no longer reconciles with its recorded transitions, historical readiness and backlog graphs show a gap. Pre-baseline learning velocity stays unknown.

Weekly and daily buckets use Colombo dates. A concept earns initial progress once, while net readiness includes regressions and subsequent recovery. Newly taught scope enters backlog only when the concept is unready at the close of the day. When a class and a learning update share a date, their event order is treated as unknown. Dated teaching and successful recall can still be graphed outside the learning baseline window.

Study credit uses the existing active interval and overlap policy. The ratio divides linked newly completed periods by credited independent hours from single-concept Learning sessions in scope. Multi-concept or unmatched time is displayed outside that attribution. A ratio needs at least five minutes of attributable time in a reliable bucket. Calibrated learning hours per period use the aggregated attributable hours and linked completions after at least three matching days. Revision calibration uses at least three days of timed successful reviews. The estimate comparison matches credited study to the same linked Planner task and uses its currently saved estimate.

## Targets and forecasts

A target family stores immutable definitions. Each contains the stable key and weight for every leaf in scope, deadline, required independent percentage and successful rounds, assumptions, initial observed weight by subject, and a dated capacity plan used for the original trajectory. Editing or archiving appends a revision. The prior definition remains in backup and target history. A new catalog version leaves the original scope in place pending explicit reconciliation.

Remaining initial scope uses the saved denominator and selects a coherent subset when coverage is below 100%. It prioritizes already taught work and weighted gaps, then includes known prerequisite work. Remaining revision work uses saved successful round counts, existing review estimates where applicable and the configured duration assumptions. Relevant obligations are joined by the existing workload identities, with covered recovery/revision estimates reconciled against target scope. Workload applies the saved percentage buffer to estimated learning, revision and additional work. Teaching periods are curriculum weight. The provisional rates are 0.75 independent learning hours and 0.25 revision hours per teaching period, with editable rates and explicit user overrides.

Capacity uses Planner's known windows, date exceptions, school, tuition, travel, rest, other blocks, study budget and recorded time today. It preserves time already placed for the target and reserves competing work. Usable capacity is bounded by both clock time and the remaining confirmed budget. Saved routine windows can contribute estimated capacity. Unknown days are counted separately. Target feasibility compares usable hours with estimated workload and reports evidence gaps and shortfall.

The target path spreads remaining weighted coverage over the saved daily capacity. Forecasts accumulate estimated equivalent work hours day by day, capped by usable capacity and, when available, recent observed pace. Confirmed-budget and additional-time scenarios are deterministic. Extra time uses slack inside a known window. Forecasts model initial learning before remaining revision when visualizing progress by phase. They do not model a probability of success or future teacher coverage. The proposal previews dated work and applies only explicitly selected entries through the existing Journey and Planner transaction. Today can promote the most material target gap among mapped concepts without replacing stronger academic priorities.

## Android Journal 3D Analytics & Charts

The Android Notebook Journal renders real study records with a pure native Flutter 3D perspective chart engine (`apps/android/lib/theme/analytics_charts.dart`). Every chart includes a `3D / 2D` depth toggle and tap/drag slice inspection with no WebView overhead and no schema changes:

- **3D isometric cube study ledger** (`Journal3DCubeLedger`): replaces flat 2D squares with stacked 3D isometric cubes grouped by subject (Combined Maths, Physics, Chemistry).
- **Personal stats strip**: all-time current & best study streak, non-rest daily target hit rate, focus purity (`seconds / (seconds + paused)` excluding `Manual` sessions), and planned-vs-actual adherence percentage.
- **Today's pace & projection chart** (`TodayPaceAnalytics`): plots cumulative independent study hours across the Colombo study window (using `session.intervals[]` when available, else proportional density), with a dotted **current-pace projection**, a dashed **needed-pace line** to hit the daily target (`plannerDay.focusBudgetMinutes ?? preferences.dailyTargetMinutes`), and horizontal 3D reference planes for **best day**, **average active day**, and **daily goal**.
- **Planned vs reality line chart** (`JournalRangeAnalytics`): compares scheduled Planner task durations (`slotMinutes ?? minutes`) with recorded independent study hours across the active range.
- **Academic time breakdown** (`Stacked3DAreaChart` + `Stacked3DSegmentBar`): stacks `independent-study`, `formal-class`, and `supervised-paper` hours over time alongside a 3D total load split bar.
- **Consistent 3D visuals across the app**: Catch-up multi-line charts, Syllabus coverage bars, NIE subject period breakdown bars, Today/Planner progress bars, and Syllabus mastery rings all share the beveled 3D lighting language.

All formulas use real owner-scoped records only; empty history displays clean zero/dash states with zero fabricated entries. No Firestore or backup schema change is required.

## Remaining limits

- Full prerequisite research and later-curriculum coverage remain incomplete. Reconciled source volumes and provisional concept subdivisions are visible in the coverage evidence table.
- Forecasts use one observation window, historical rates and current schedules. They do not estimate statistical confidence, guarantee review outcomes or reserve hypothetical time.
- The current UI uses one completion percentage and one round requirement per target. Per-subject assumptions come from observed subject evidence, then the target-wide override or default. The plan preview proposes dated entries. Placement in exact clock slots remains in Planner.
- Sparse evidence, out-of-band imports, same-day ordering, older untracked learning states and unknown lesson sources limit historical precision. Date filters cap custom history at 366 days, target deadlines span up to 366 days from creation or revision, and the completion search extends 60 days beyond the later of today or the deadline.
- The release keeps the existing single owner-scoped Firestore collection, Zod validation, version 3 backup envelope, Spark compatibility and IndexedDB cache. Local browser verification uses the disposable demo Firebase emulator.
