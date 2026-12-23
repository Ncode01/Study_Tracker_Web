# Release A01 execution ledger

**Target:** 2026-12-24 04:00 Asia/Colombo (2026-12-23 22:30 UTC).  
**Repository:** `Ncode01/Study_Tracker_Web`  
**Integration branch:** `integration/academic-journey`  
**Status:** Integration ported and core checks passed; independent review pending. No release or deployment performed.

**Execution window:** 2026-12-23 19:39–19:44 UTC (checkout inspection through verification).

## Branch and evidence

| Evidence | Exact reference or result | Status |
| --- | --- | --- |
| Start point | `main` / `origin/main` = `218c574bd2078c671bec02db748a744909d21ae7` | Verified clean before branch creation |
| Journey source | `feature/academic-journey` = `06fd94ca1ced346e4ef8cfdcdcec05ac22c88ac2` | Fetched and verified |
| Shared base | `7a8000ddaf6d233fd1266b73d59eff25c938f6c2` | Verified |
| Integration branch start | `integration/academic-journey` created from exact `origin/main` | Done |
| Ported source commits | `d16fdfe`, `32710e3`, `06fd94c` | Cherry-picked in order; docs data-model conflict resolved in favor of canonical main documentation |
| Current integration tip | `8de07660e1d425602e68f08899296f93b5f76909` before verification record | Verified local tip |
| Remote integration ref | `0953da5defef45efa535154d9b8f241dc7c2ee3c` (`refs/heads/integration/academic-journey`), verified with `git ls-remote` |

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

- `npm run typecheck`: passed. `npm run lint`: passed. `npm test`: 13 files and 77 tests passed. `npm run build`: passed; Vite reports the existing large chunk warning (main JS bundle ~1.09 MB minified).
- Browser entry-point verification: not run. No configured authenticated workspace is available in this environment; the entry-point route is wired at `/syllabus/journey`.
- Mobile validation (F) and Hesara validation (G): deferred by scope.
- Curriculum catalog coverage is intentionally incomplete for every practical, competency outcome, objective, formula, and Sinhala label; see `ACADEMIC_JOURNEY.md`.
- R16 sync risk remains unresolved: local and remote synchronization can still conflict across stale edits; no sync protocol change is included in A01.
- Independent review is pending. Do not continue implementation until that review is received.
