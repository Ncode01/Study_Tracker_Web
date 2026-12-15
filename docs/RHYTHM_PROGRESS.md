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

The GitHub CLI is not installed in this environment. The authorized Git push succeeded, and the remote branch tip matches local commit `9a13d5299d7588eb2a0e791b58eca7223fa9024b`.

## Remaining

- Resolve the unexpected live Firestore rules difference with the project owner before any production deployment.
- Do not merge into `main` or continue to another Rhythm phase.
