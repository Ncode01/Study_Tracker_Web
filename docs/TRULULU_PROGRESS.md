# Trululu pilot

- Baseline bbdb1a3, existing work branch. No production writes or deployment.
- Shell and theme scoped to the authenticated pilot. The other workspace keeps its navigation.
- Additive plans, availability, milestones, owner-only rules, preview and transactional apply.
- Today uses the existing review, priority and exam data. Planner has week, month and long-term views.
- Studies uses the existing topic editor and study records. Notebook draws actual focus and prints locally.
- Typecheck, lint and build passed. Vite warned about chunks over 500 kB.
- 24 unit tests, 5 Firestore rules tests and 11 Chromium browser tests passed.
- Checked light and dark widths 1440, 1280, 390 and 320. Inspected desktop and mobile captures and the one-page landscape A4 print.
- Local evidence in test-results/workspace-paper-layouts-and-printable-actual-time/ includes 30 PNGs and monthly.pdf. Rerun the browser suite to regenerate.
- Known concurrency and midnight limitations are in ARCHITECTURE.md. Carry-over uses explicit moves before preview.
- Pending release work includes deploying configured rules with the UI and evaluating the pilot on real devices.
