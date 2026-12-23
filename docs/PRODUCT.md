# Product direction

Trululu (historically named StudyForge in internal code and documentation) is a personal academic operating system for Sri Lankan A/L learners. Its job is to help a learner understand their position, decide what matters, plan, study, record what actually happened, and choose a useful next action.

## Product principles

- **Enter a fact once.** Today, Studies, Planner, Focus, Progress, and Notebook should work from shared academic records instead of creating competing copies.
- **Planned work is not actual work.** A date, estimate, task, or reservation is an intention. Attendance, focus time, review outcomes, and assessment results are evidence only when recorded.
- **Never invent evidence.** The product may suggest work or explain uncertainty; it must not fabricate study, attendance, marks, mastery, or syllabus completion.
- **Independent study is primary.** School and tuition context can explain coverage and recovery needs, while personal study remains available and meaningful on its own.
- **Make the next action clear.** Summaries should help a learner act without hiding source, scope, uncertainty, or existing work.
- **Keep the experience personal.** Trululu should feel like a warm, authored study notebook with readable content and calm controls, not a generic dashboard.
- **Protect accounts and operating cost.** Keep the existing owner-isolated account model and Firebase Spark target. Do not add runtime paid AI services.

## Current candidate and boundaries

At the time this guide was written, the review candidate is integration commit `7069f2f42b46528f46e6eeb160cba457572e65ee`; its application source and test tree matches `1999056022993107e94b2d49bcd5fa1bb0209908`. Its core checks passed, including 117 unit tests. Two targeted Playwright scenarios passed, but the overall Firebase CLI command exited 2 during teardown, so this is not a clean full browser-suite result. The candidate includes the current web pilot and bounded A/L curriculum work. The implementation notes and execution ledger describe which flows and checks are present. They also record important gaps: catalog coverage and prerequisite research are not complete, and broad mobile, accessibility, and browser release validation has not been completed. Treat those statements as candidate status at this revision, not as a claim about later changes.

Future mobile delivery and any additional learner or workspace scope remain future work and require separate approval. Do not imply that this web candidate proves those extensions are implemented or ready. Preserve account isolation and avoid importing or exposing another learner's records.

## Product references

- [Academic system and record boundaries](ACADEMIC_SYSTEM.md)
- [Data model](DATA_MODEL.md)
- [Journey curriculum and evidence limits](ACADEMIC_JOURNEY.md)
- [Visual and interaction conventions](DESIGN_SYSTEM.md)
- [Execution ledger and verification status](EXECUTION_LEDGER.md)
