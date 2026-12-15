# Rhythm Release — Batch 02

Branch: `rhythm/02-academic-foundation`

Base: `965958385e0babf01a778e4e6566bd04e9423b8f`

Implementation status: verified locally; production deployment blocked by the live-rules safety gate.

## Completed

- Package A: deployment argument/cleanup coverage, owner CRUD isolation checks, and deployment documentation.
- Package B: typed activity metadata, compatibility helpers, graph and backup validation, Firestore shape checks, and snapshot preservation.
- Package C: deterministic backlog derivation for lessons, revisions, readiness, weaknesses, mistakes, and existing undated tasks.
- Packages D–E: Planner Backlog view, local filters, grouped lesson topic selection, task prefill, explicit activity type editing, and existing-task reuse.
- Package F: emulator browser coverage and reviewed desktop/mobile, light/dark, creation-form, and empty-state screenshots. Screenshots remain in ignored test output.

## Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test` | 58 passed across 10 files |
| `npm run test:deployment` | 8 passed |
| `npm run test:rules` | 6 passed |
| `npm run build` | Passed; Vite reported existing large-chunk warnings (>500 kB) |
| `npm run test:e2e` | 27 passed |
| `git diff --check` | Passed |

Screenshots were captured from Playwright and inspected at 1280px desktop and 390px mobile widths. No horizontal overflow or visual corrections were needed.

## Production release gate

Firebase CLI authentication and configured project/owner settings were verified. No emulator environment was active during the read-only production rules inspection. A rollback copy of the currently deployed Firestore rules was saved outside the repository at:

`C:\Users\child\AppData\Local\StudyForge\rollback\firestore-rules-2026-12-15T06-52-49.689Z.txt`

The live Firestore rules do not match the audited parent rules. The live authorization function only checks that the path UID matches the signed-in UID; it does not contain the audited owner allowlist or password-provider restriction. The proposed rules add those restrictions and the activity metadata checks. Per the release instructions, deployment stopped when this unexpected production difference was found. Hosting was not deployed. No production Authentication, billing, or record changes were made.

At Batch 02 close, the authorized Git push succeeded and the remote matched local commit `9a13d5299d7588eb2a0e791b58eca7223fa9024b`.

## Batch 03 progress (implementation branch `rhythm/03-academic-workflows`, audited base `5929f227fa6b8a6972f3c5ce458e3b1209c2c7f4`)

This file records package results, not a moving branch tip.

- Package A: complete. Backlog tasks use structured provenance and conservative legacy matching, reuse the same task after source edits, preserve archived topic references during backup import, prioritize confirmed exams only in Backlog, and distinguish cached/offline/error states. Undated tasks can be scheduled by editing the existing task. Firestore rules validate supported provenance fields and reject task metadata on unrelated record kinds.
- Package B: complete. A/L study tasks support multiple selected topics, independent study type/purpose/estimate/time fields, compatible single-topic backup fields, and guarded multi-topic execution. Archived historical topic references remain importable while new choices remain limited to active topics.
- Package C: complete. Missed lessons can have linked recording metadata, safe external links, duration/rate/extra learning estimates, and manually recorded seconds. Backlog shows remaining time and offers explicit topic catch-up after playback; playback never fabricates study time or changes lesson learning state. Recording progress and task linkage are validated locally and in Firestore rules.
- Package D: complete. Planner can manage bounded recurring class commitments, preview and skip dates, detect conflicts, and create deterministic agenda occurrences atomically. Existing occurrence edits remain independent from future series edits. Past/current school and tuition occurrences can be recorded as lessons with actual topics and attendance, without creating duplicate lessons.
- Regression checks cover provenance, archived imports, recording math and links, recurrence bounds/conflicts/idempotency, and Firestore rules. Browser coverage exercises multi-topic create/edit, recording setup/progress/catch-up, recurring preview/generation/attendance, and undated task scheduling.

### Batch 03 verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test` | 72 passed across 12 files |
| `npm run test:deployment` | 8 passed |
| `npm run test:rules` | 7 passed |
| `npm run build` | Passed; Vite reported the existing large-chunk warning (>500 kB) |
| `npm run test:e2e` | 30 passed |
| Focused browser regressions after final form-state updates | Backlog source detachment and recurring commitment scenarios passed |
| `git diff --check` | Passed before commit |

Playwright screenshots were reviewed for the recording editor (desktop and mobile dark), recurring editor (desktop), generated class agenda (mobile dark), and multi-topic study editor. Captures remain in ignored `test-results` output, including `workspace-missed-lesson-re-4cb05-ire-explicit-topic-catch-up/recording-configuration.png`, `recording-mobile-dark.png`, `workspace-Planner-previews-9cb7e-recurring-class-occurrences/recurring-editor.png`, `generated-agenda-mobile-dark.png`, and `workspace-Planner-creates--a7cdc-h-explicit-type-and-purpose/multi-topic-activity.png`.

## Remaining

- Production rules deployment remains blocked. A fresh read-only check could not retrieve the live rules because the local Firebase CLI token refresh failed with `Unable to refresh auth: not yet authenticated`, even though `firebase login:list` reports a signed-in account. The prior production inspection recorded a live rules mismatch with the audited owner allowlist/password-provider restrictions. No production rules or Hosting deployment was attempted in Batch 03; the live rules must be re-read and reconciled before deployment.
- Do not merge into `main` or continue to another Rhythm phase.

## Logic Sprint A (`rhythm/logic-foundation`)

Starting point: `08c1b82d65fd13df6ef3434dd49dbffab67ba900` (`rhythm/03-academic-workflows`). Work was performed in a separate Git worktree.

### Implemented

- Recurring series can be saved independently, including with an empty skipped-date list. Generation refreshes server records and recalculates conflicts immediately before a transaction that verifies the series and relevant scheduled records, then saves the series and new deterministic occurrences atomically. A changed preview is rejected for review. Existing occurrences are preserved when series fields change or the series is archived.
- Lesson recording and lesson catch-up now use distinct provenance kinds. Recording tasks cannot satisfy a catch-up obligation; legacy lesson provenance is conservatively matched. Provenance validation checks source kind, subject, activity compatibility, and topic overlap.
- Recording edits retain exact second-level duration and continue to validate HTTP/HTTPS URLs and playback bounds. Playback remains manually correctable and independent of attendance, learning, catch-up, and study sessions.
- Firestore rules restrict activity, provenance, recording, block, and series metadata to their record kinds and validate linked record kind/fields after atomic writes.
- Added `docs/RHYTHM_LOGIC_CONTRACTS.md` with existing contracts, record ownership, transitions, invariants, reusable transaction methods, limitations, and proposed minimal extensions for downstream workstreams.

### Limitations and downstream dependencies

- Firestore generation refreshes the user's record collection, then transactionally re-reads the series and scheduled records that informed the preview. Firestore Web SDK transactions do not transact the collection query, so a new conflicting record inserted in the interval between refresh and transaction is not fully protected against.
- Firestore rules check linked record compatibility, while complete multi-topic membership and historical graph compatibility remain enforced by client graph validation. Rules emulator verification was deferred by the sprint restriction.
- Timer modes, multi-topic execution semantics, revision batches, staged paper attempts, and activity-classified statistics are documented as proposals only; architect decisions are required before implementation.
- Legacy records without provenance remain inherently ambiguous. No historical lesson/topic selections were rewritten, and no destructive migrations were performed.

Test and full-build verification was deferred as directed. `npm run typecheck` and `npm run lint` passed. No test suites, emulator, deployment, browser, or screenshot checks were run.
