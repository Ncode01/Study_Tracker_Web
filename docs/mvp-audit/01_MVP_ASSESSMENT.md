# MVP assessment

**Verdict: useful components with incomplete daily workflows.** Trululu can hold a topic map, record separate coverage and learning, schedule actual commitments, save timer sessions, and track reviews and assessment corrections. A student still has to reconcile several lists to decide what is due, put it on the calendar, and confirm that it was resolved.

## Audit baseline

- Repository: Ncode01/Study_Tracker_Web. Starting branch `rhythm-v1/planner-experience`, base SHA `175a86ea0d34d5dd069238138e6726d764ee1050`.
- The inspected checkout already had edits to `src/notebook-ui.tsx`, `src/planner.css`, `src/planner.tsx`, `src/study-sketch.tsx` and an untracked `src/fonts/`. Browser and check results apply to that working tree. The audit commit contains documentation and screenshots only.
- Evidence uses the two supplied briefs, active Nadula web routes, source and existing tests, and disposable Firebase emulators. Screenshots use a fresh account with no personal study history. Prior screenshots under [craftsmanship](../craftsmanship/) are historical implementation examples. No separately approved mockup was supplied in the attachments or found in the checkout.
- Typecheck, lint, all 68 unit tests and build passed. See [workflows](04_ACADEMIC_WORKFLOWS.md) for targeted browser verification and [visual audit](05_SCREEN_AND_UX_AUDIT.md) for rendered evidence.

## Release blockers

1. **No common lifecycle for pending work.** Today ranks topics and shows separate review and recording/correction lists. Planner primarily queues tasks and date-specific agenda rows. Overdue revisions, old recordings, retests and paper follow-up can require hunting across pages. A dated task and a derived academic obligation can represent the same work.
2. **Several actions lose context across screens.** A recommendation that does not fit can open a date in Planner without carrying the topic or purpose. Missed material can be marked caught up, but the timed learning path must also resolve the original lesson scope and preserve its absence.
3. **Reporting uses different definitions.** Today and Planner use independent study. Notebook Month combines independent study with formal instruction and supervised papers in its colored totals. The same completed day can therefore look larger on Month.
4. **Input quality limits useful recommendations.** The starter curriculum is an editable outline. Readiness depends on manually recorded lessons, reliable prerequisites and real exam information. Exam date confidence is coupled to scope confidence in the existing UI and ranking.
5. **The briefing and planning surfaces require too much scanning.** Keep the personal paper aesthetic. Make the next action, today's usable time and each obligation's state readable before the full schedule and configuration.

The MVP gate is passing the nine journeys with coherent record identities and totals from a blank workspace through populated states. Web, owner-only data and Firebase Spark remain constraints. See [ordered packages](07_MVP_COMPLETION_PLAN.md).
