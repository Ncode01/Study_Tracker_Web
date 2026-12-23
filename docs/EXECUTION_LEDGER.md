# Release A01 execution ledger

**Target:** 2026-12-24 04:00 Asia/Colombo (2026-12-23 22:30 UTC).  
**Repository:** `Ncode01/Study_Tracker_Web`  
**Integration branch:** `integration/academic-journey`  
**Status:** Integration ported; verification and independent review pending. No release or deployment performed.

## Branch and evidence

| Evidence | Exact reference or result | Status |
| --- | --- | --- |
| Start point | `main` / `origin/main` = `218c574bd2078c671bec02db748a744909d21ae7` | Verified clean before branch creation |
| Journey source | `feature/academic-journey` = `06fd94ca1ced346e4ef8cfdcdcec05ac22c88ac2` | Fetched and verified |
| Shared base | `7a8000ddaf6d233fd1266b73d59eff25c938f6c2` | Verified |
| Integration branch start | `integration/academic-journey` created from exact `origin/main` | Done |
| Ported source commits | `d16fdfe`, `32710e3`, `06fd94c` | Cherry-picked in order; docs data-model conflict resolved in favor of canonical main documentation |
| Current integration tip | Fill with `git rev-parse HEAD` at completion | Pending final commit |
| Remote integration ref | `git ls-remote --heads origin integration/academic-journey` | Pending push and exact SHA verification |

## Assessed contracts

- `AcademicWork` and `pendingAcademicWork` remain the Planner source of truth for correction minutes/marks-pending, review cycle identity, lesson recovery, recording and paper occurrences, and standalone tasks.
- Main's `creditedSessions`-based subject balance and study accounting are preserved. The graph change supplies readiness and prerequisite recovery to recommendation ranking only.
- `Planner.startWork` continues to persist a missing recording occurrence keyed by `item.id` before Focus. Focus launch remains through `useStartFocus`, including active/reloaded-session checks, leaf topic/subject validation, and review cycle checks.
- Topic detail keeps marks-pending behavior and gains the Journey link. Coverage history/source/attendance remains on the main implementation.
- Catalog nodes without corresponding live topic leaves remain catalog-only. Combined Mathematics remains a reporting group; no duplicate task/work records or fabricated mastery are introduced.

## Release sequence

| Release | Scope | Status |
| --- | --- | --- |
| A | Foundation | Complete in main; preserved |
| B | Curriculum, dependencies, Journey, workload, class and recording | Journey and graph ported; integration verification pending |
| C | Revision, Focus, Planner, papers and recommendations | Canonical main behavior preserved; focused integration verification pending |
| D | Today, Studies, Notebook, Settings and visual | Journey navigation wired into existing Studies/syllabus surfaces; visual review pending |
| E | Stable web verification | Pending required repository checks and entry-point review |
| F | Mobile | Deferred |
| G | Hesara | Deferred |

## Verification and remaining issues

- Required `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`: pending.
- Browser entry-point verification: pending; a configured authenticated workspace may not be available in this environment.
- Mobile validation (F) and Hesara validation (G): deferred by scope.
- Curriculum catalog coverage is intentionally incomplete for every practical, competency outcome, objective, formula, and Sinhala label; see `ACADEMIC_JOURNEY.md`.
- R16 sync risk remains unresolved: local and remote synchronization can still conflict across stale edits; no sync protocol change is included in A01.
- Independent review is pending. Do not continue implementation until that review is received.
