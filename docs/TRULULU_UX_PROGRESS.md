# Trululu Phase 3

- A — Grade and term filters, collapsed chapters, subject-wide search and a shared picker use the existing topic index.
- B — Inline status, explicit short-note save, lesson selection and same-ID scope editing use existing repository methods.
- C — Contextual starts use the stopwatch. Ordinary Finish saves the frozen draft and revision outcomes submit the linked transaction. Quick study uses the same task form across Studies and Planner.
- D — Today separates targets from availability. Planner keeps manual tasks available before setup. Notebook highlights today and prints the month in page flow.
- E — Disposable emulator data covers 577 active leaves, repeated chapters, missed lessons, tentative exams, scheduled reviews and a rest day. Browser checks inspect exported records and exercise keyboard, offline retry, stale edits and account isolation.

## Verification
- Original commit 099de91 passed the two baseline flows for topic study and reviews. Topic start and ordinary finish each went from two actions to one. Revision finish went from four to two, counting menu opening and selection separately.
- Typecheck and lint passed. All 25 unit tests and 5 rules tests passed. Build passed with two chunks over 500 kB.
- All 16 browser tests passed, including desktop light and mobile dark daily workflows and layout checks at 1440, 1280, 390 and 320 pixels. Expected permission, contention and offline logs appeared during negative tests. Node also warned about conflicting terminal colour flags.
- Printed the monthly fixture on one A4 landscape page. Browser captures stay in ignored test-results.
- Existing limitations remain for overlapping sessions on separate devices and proportional allocation across Colombo midnight. No production data or hosting changes.
