# ADR-0003: Evidence-Only Study Accounting & `Asia/Colombo` Boundaries

- **Status:** Accepted

## Context

Academic trackers easily become misleading when planned schedules, attendance guesses, or overlapping sessions inflate study totals. Both learners follow the Sri Lankan GCE A/L schedule, where calendar days must match local time regardless of device locale.

## Decision

- **Enter a fact once:** Today, Studies, Planner, Focus, and Notebook derive from shared canonical records rather than duplicating state.
- **Planned work ≠ actual work:** Tasks, blocks, routine windows, and targets are intentions. Only recorded sessions, attendance, review outcomes, and assessments count as evidence.
- **Never fabricate evidence:** Missing attendance, marks, or prerequisite research stay explicitly `unknown` / `unresolved` / `pending`. No fake or demo study records.
- **`Asia/Colombo` (`+05:30`) everywhere:** All day keys (`YYYY-MM-DD`), midnight splits, streaks, and schedules use fixed `+05:30` Sri Lanka time.
- **Classified time accounting:** Separate `independent-study`, `formal-class`, `supervised-paper`, and `logistics` (0 credit). Independent study is the primary measure for daily totals, targets, streaks, and Catch-up.
- **Exact interval clipping & overlap deduplication:** Both clients clip active `intervals` arrays to `Asia/Colombo` day windows (with proportional fallback for older sessions lacking intervals) and deduplicate overlapping instants once rather than double-counting.

## Consequences

- Study charts, Catch-up debt, and streaks stay honest across midnight boundaries and multi-device records.
- Both Web (`src/study-time.ts`) and Android (`AlCalculations.sessionSecondsInWindow`) must preserve matching clipping and classification semantics.
- Missing historical intervals or pre-baseline learning states are labeled honestly rather than smoothed over with invented numbers.
