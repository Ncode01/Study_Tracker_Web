# Release A01 execution ledger

**Target:** 2026-12-24 04:00 Asia/Colombo (2026-12-23 22:30 UTC).  
**Repository:** `Ncode01/Study_Tracker_Web`  
**Integration branch:** `integration/academic-journey`  
**Status:** B01, B02b, B04a, B03, B04b, C01, C03, C02, C05 and A05 are merged into the integration candidate. Combined-tree typecheck, lint, all 117 unit tests and build passed. Two focused browser scenarios passed, but the Firebase CLI command exited 2 during teardown; this is not a clean full-browser-suite pass. `main` remains unchanged; no production release or deployment has occurred.

**Execution window:** 2026-12-23 19:39–22:13 UTC (integration and verification).

## Branch and evidence

| Evidence | Exact reference or result | Status |
| --- | --- | --- |
| Start point | `main` / `origin/main` = `218c574bd2078c671bec02db748a744909d21ae7` | Verified clean before branch creation |
| Journey source | `feature/academic-journey` = `06fd94ca1ced346e4ef8cfdcdcec05ac22c88ac2` | Fetched and verified |
| Shared base | `7a8000ddaf6d233fd1266b73d59eff25c938f6c2` | Verified |
| Integration branch start | `integration/academic-journey` created from exact `origin/main` | Done |
| Ported source commits | `d16fdfe`, `32710e3`, `06fd94c` | Cherry-picked in order; docs data-model conflict resolved in favor of canonical main documentation |
| A01 integration tip | `8de07660e1d425602e68f08899296f93b5f76909` before verification record | Historical initial delivery tip |
| Integration ancestry | A02 `686e119`; A03 `1e9da2c`; A04 Planner CSS merge `4209c7d`; B02a workload `644d330` merged at `c0af0cdc594bdb25c6212886766bbcfa2958947a` | Verified refs in history/remote |
| B01 merge candidate | `853d9b4229d33bcb2abd4df9984f010cd5963b77` | Non-FF merge of exact corrected feature head `396f2f5f5ddfe150457b57d6fa4981a195fdc26f` into exact `c0af0cdc594bdb25c6212886766bbcfa2958947a` |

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
| B | Curriculum, dependencies, Journey, workload, class and recording | B03 catalog and graph merged; combined checks passed |
| C | Revision, Focus, Planner, papers and recommendations | B04a canonical batch-planning work merged; combined checks passed |
| D | Today, Studies, Notebook, Settings and visual | Journey navigation wired into existing Studies/syllabus surfaces; visual review pending |
| E | Stable web verification | Required repository checks passed; broad browser suite not rerun |
| F | Mobile | Deferred |
| G | Hesara | Deferred |

## Verification and remaining issues

- Latest post-review `npm run typecheck`: passed. `npm run lint`: passed. `npm test`: 13 files and 79 tests passed, including regression checks for recovery context and canonical missed-work resolution. `npm run build`: passed; Vite reports the large main chunk warning (~1.09 MB minified).
- Browser entry-point verification: not run. No configured authenticated workspace is available in this environment; the entry-point route is wired at `/syllabus/journey`.
- Mobile validation (F) and Hesara validation (G): deferred by scope.
- The older notebook-style Planner presentation was not ported in A01. Some main Planner styles already cover the current page; the remaining presentation-only adaptation is deferred, with the current two-column Planner structure and responsive order preserved.
- Curriculum catalog coverage is intentionally incomplete for every practical, competency outcome, objective, formula, and Sinhala label; see `ACADEMIC_JOURNEY.md`. The eight verified Sinhala terms are now UTF-8 source text and remain limited to those labels.
- R16 sync risk remains unresolved: local and remote synchronization can still conflict across stale edits; no sync protocol change is included in A01.
- At the initial A01 checkpoint, independent review was pending; subsequent reviews and merges are recorded below.

## A01 independent review fixes

- Journey Focus now selects only ordinary tasks for ordinary study, and only current-cycle revision tasks for revision. Recovery launches require an explicitly selected missed lesson and carry its recovery work identity and task/plan identity; non-selected recovery obligations cannot attach implicitly.
- Journey missed overlays derive from `recoveryRemaining`, including missed occurrence outcomes and actual recovered topic IDs, while historical attendance stays unchanged. Batch planning routes current revision and missed-recovery obligations to canonical Planner work instead of creating competing standalone tasks.
- Topic assessment history displays “Marks pending” when score/maximum are absent. Eight Sinhala gas-term labels were restored from the cited NIE resource and verified as UTF-8 bytes.
- Focused unit coverage was added. Browser entry-point coverage remains unrun due to no authenticated workspace; no browser suite or deployment was run.

**Reviewed code commit:** `769897cf1acaea0b114e35da88b3fe5b8c4fc745`. This exact commit passed the recorded post-review typecheck, lint, 79 tests, and build before this ledger-only pointer update. `src/journey-catalog.ts` was additionally byte-checked for all eight full UTF-8 terms and absence of the previous question-mark placeholders.

## A03 corrections

- A03 begins at verified remote integration SHA `686e11950f32d1788ff1e1f86a476d06a84f9ea4`. A stale selected recovery lesson now returns an explicit error before Focus and cannot fall back to generic learning. Generic task lookup excludes retest tasks. Historical missed attendance is annotated per lesson using `recoveryRemaining`, preserving attendance while reflecting actual occurrence and session recovery evidence.
- Older notebook Planner presentation remains pending; no Planner styling or page structure was changed in A03.

## B01 academic-intelligence-catalog

- **B01 branch start:** `feature/academic-intelligence-catalog` created from A03 `1e9da2cd6e2aa12187f3ad074820b7770c3f1e0e` (the A03 integration branch head).
- **Single-owner files:** `src/journey-catalog.ts` owns the node metadata contract/resolver; four `src/journey-*.txt` files own subject catalog additions; `src/journey-dependencies.txt` owns proposed relationships; `src/journey-detail.tsx` exposes unresolved prerequisite research; `tests/academic-journey.test.ts` guards references, metadata defaults, duplicate IDs and the required DAG; this document records scope and gaps.
- **Before → after concepts:** Physics 209 → 240 (+31), Chemistry 232 → 258 (+26), Pure Mathematics 107 → 127 (+20), Applied Mathematics 71 → 85 (+14); total 619 → 710 (+91). The B01 concepts append to existing route IDs and preserve all prior IDs.
- **Before → after relationships:** 143 required / 14 helpful / 3 related → 188 required / 25 helpful / 5 related after source-review corrections, including two cross-subject related links. All endpoints resolve, IDs remain unique, and the test checks the complete default required graph is acyclic.
- **Metadata behavior:** every concept has an official source URL, competency reference, editorial-breakdown provenance, and explicit unresolved research and prerequisite status unless later reviewed. Selected objectives, formulas and practical competency notes are source-scoped. Unreviewed nodes and absent edges never imply readiness.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm test` (13 files, 80 tests), and `npm run build` passed on the complete B01 source and catalog tests. Build emits a large main chunk warning (~1.10 MB minified). No browser suite was run. No persisted user data was modified.
- **Remaining B01 gaps:** the appended package is partial. The `ACADEMIC_JOURNEY.md` section “B01 metadata and limits” records remaining syllabus and term-table ambiguities, missing detailed practical/objective/formula coverage, and later-priority units not included. B01 was not a claim of full syllabus coverage; at this historical checkpoint its review was pending and it had not yet merged.

**B01 branch was initially created at:** A03 `1e9da2cd6e2aa12187f3ad074820b7770c3f1e0e`. The branch tip at source-review correction start was `e7497ac1921408146d7d2fb731849e8e796092f4`. The integration branch later received A04 at `4209c7d5344bf7f3a12fb3b174d2d9c87da85676` and currently points to `c0af0cdc594bdb25c6212886766bbcfa2958947a`; A04 was CSS-only, and neither integration update is included in this separate B01 feature branch. B01 remains unmerged.


## B01 source-review corrections

- Corrected Chemistry practical references: electron-domain geometry → experiment 2, printed p. 15; neutralization → experiment 7, printed p. 31. Molar volume uses the existing `chemistry/4.2/molar-volume` ID with Vₘ = RT/P and competency 4.2 (printed p. 13 / PDF p. 21); removed its candidate duplicate. Bohr reference corrected to competency 1.3, printed p. 3. Electron configurations now distinguish neutral ground-state atoms Z = 1–54 from the existing ions topic. Removed the duplicate Dalton topic and kept ionic lattice structure distinct from Unit 5 quantitative lattice enthalpy.
- Chemistry relation corrections: Bohr, hybridization/pi overlap, standard states, mean-square speed/distribution and ideal-gas/Dalton links are helpful where appropriate; added Aufbau-Pauli-Hund rules before exceptions. Half-equation and oxidation-number methods cite competency 3.2, printed p. 11.
- Physics links now point to the verified apparatus handbook pages and teacher guide for competency 2.7; removed unverified generic manometer scope. Reclassified measurement/FBD/torque links as helpful, made angular momentum the required prerequisite for its conservation, and made dimensional formulae required (derived units helpful) for dimensional derivation. Calorimetry practical skill is distinguished from energy-balance calculation.
- Pure Mathematics concavity now depends on higher derivatives; inverse-function wording separates one-to-one on image from surjectivity onto the stated codomain. Added the restricted-domain prerequisite for inverse-trigonometric derivatives. Non-integer-power convergence remains explicitly extension/unverified.
- Applied Mathematics centre-of-gravity stability is under the existing competency 2.12–2.17 Grade 13 Term 2 route; removed the duplicate force-couple reduction concept and enriched the existing node. Projectile-angle objective now states equal levels, fixed speed and no drag.
- Final counts after corrections: 710 concepts (Physics 240, Chemistry 258, Pure 127, Applied 85); 188 required, 25 helpful, 5 related edges. Tests verify unique IDs, resolved endpoints, explicit metadata enums/defaults and the required DAG.
- Before integration, after subject corrections, `npm run typecheck`, `npm run lint`, `npm test` (13 files, 80 tests), and `npm run build` passed. Build warning: main JavaScript chunk ~1.11 MB minified. `git diff --check` passed. No browser suite, integration merge or deployment had been run at that historical stage.


**Historical B01 subject-review checkpoint:** `2c45802382337ee572270cc8fe231598fb604ee6`; B02b follow-on and focused browser coverage were pending at that time. Later B02b status and browser evidence appear below.


## Combined integration candidate

- Combined candidate starts at merge commit `853d9b4229d33bcb2abd4df9984f010cd5963b77`, with first parent `c0af0cdc594bdb25c6212886766bbcfa2958947a` and second parent corrected B01 `396f2f5f5ddfe150457b57d6fa4981a195fdc26f`. No conflict markers or overlapping edits were found in the merged source review.
- Candidate verification: `npm run typecheck`, `npm run lint`, `npm test` (13 files, 82 tests), and `npm run build` passed. Build emitted the existing large JavaScript chunk warning (~1.11 MB minified). Focused browser run `INK_TEST_PATTERN='Academic Journey opens from Studies|MVP Planner shows actual paused study' npm run test:e2e` passed (2/2) on Firebase demo project `demo-studyforge` with synthetic fixtures and Chromium. The first attempt exposed a non-writable default Firebase cache path; retry with `FIREBASE_EMULATORS_PATH=/tmp/studyforge-firebase-emulators` and an isolated config succeeded. `git diff --check` passed.
- B02b merged at `01a3132daf0008f2c8def772576517f36ffceca3`, with coverage evidence commits `4e05cda65f067a17071b53b1381ecde5677333c6` and `09e0a66fcfb0d1ceb577d9e94500433a935e0c83`. Its scope includes raw coverage evidence, topic-detail attendance/catch-up handling and five `coverage-evidence.test.ts` regressions. All five are included in the combined passing unit suite recorded below.

## B03 curriculum-completion branch

- Worktree started clean from exact merged integration SHA `7281916b52cd7a1afcf1a3bf4d85035ab0a75ad1` on new branch `feature/academic-curriculum-completion`; `origin/integration/academic-journey` was independently rechecked at the same SHA before branching. The new feature remote ref was not present at the start. Tested source tip `9e5ad54b5fcfb945a6b1b0b217ea15aaa02141e6` was pushed and verified at `origin/feature/academic-curriculum-completion` before this ledger update.
- Scope ownership follows the request: static catalog/data, dependency graph, Journey metadata display, catalog tests, and Journey/ledger documentation. No B02b coverage/topic-detail files or persisted schema were changed.
- Initial B03 integration added 266 concepts; the subject-reviewed correction removed one duplicate Physics practical concept, so current B03 adds 265 concepts (128 Physics, 70 Chemistry, 36 Pure Mathematics, 31 Applied Mathematics) while retaining all 710 existing concept IDs; current total 975. It maps 43 Physics practical entries covering numbered experiments 1–42 including lens variants 21.1/21.2, plus all 45 Chemistry handbook experiments. Current inferred graph count is 302 (259 required, 38 helpful, 5 related); static endpoint and DAG validation passed. The graph is pedagogical inference and each node's prerequisite research stays unresolved by default.
- Changed: `src/journey-physics.txt`, `src/journey-chemistry.txt`, `src/journey-pure.txt`, `src/journey-applied.txt`, `src/journey-catalog.ts`, `src/journey-dependencies.txt`, `src/journey-detail.tsx`, `tests/academic-journey.test.ts`, `docs/ACADEMIC_JOURNEY.md`. Journey detail already rendered curriculum metadata; the source correction adds a separate link for supplementary teacher-guide evidence. No browser run is planned because the merged integration candidate already passed both focused desktop cases and the B03 corrections are catalog metadata and source links.
- Initial B03 verification (before the final subject-review correction): `npm run typecheck` and `npm run lint` passed; `npm test` passed (13 files, 83 tests); `npm run build` passed with a large JavaScript chunk warning (~1.15 MB minified); `git diff --check` passed. The first full test run found one duplicate slugged Physics subtopic and one incorrect test lookup; both were fixed, then the focused Journey test (8/8) and full suite passed. Browser tests were not repeated for this catalog/source update; the B02 integration candidate's focused two-case desktop run remains the latest browser evidence.
- After the initial B03 review corrections, code commit `9e5ad54b5fcfb945a6b1b0b217ea15aaa02141e6` passed typecheck, lint, 83 tests and build. The final subject-review correction commit `45799bd4357804a897deebcfdf68fe9cb4fd1645` fixes the Chemistry handbook's +8 PDF page offset (including old explicit links), indexes Physics practicals 3 and 4, removes a duplicate temperature-coefficient practical concept, marks retained Physics extensions, qualifies SHM and tractive-force objectives, supports both weak-acid and weak-base buffer forms, cites Pure 23.7 to final-syllabus PDF p. 44 with teacher-guide p. 83 supplementary, verifies Applied 5.4/5.5 at PDF p. 77 / printed p. 65, and downgrades three speculative edges to helpful. It passed `npm run typecheck` and focused `npm test -- --run tests/academic-journey.test.ts` (8/8); no full suite was rerun for these narrow corrections. A final wording-only edit aligns the SHM relationship explanation with the acceleration-displacement objective; no tests were repeated. The catalog remains at 975 concepts; the practical index is 88 entries; graph totals are 302 edges (259 required, 38 helpful, 5 related). `git diff --check` passed.
- Remaining source limits are recorded in `docs/ACADEMIC_JOURNEY.md`: Physics competency 2.7 guide/syllabus mismatch; Chemistry Unit 14.8 absent, Unit 10 term placement mismatch, Arrhenius and molar-conductivity scope unresolved; Pure non-integer binomial convergence and complex roots unresolved; Applied term-table competencies 5.6–5.9 unresolved. This is not a full-syllabus-completion claim.
- B03 was based on `7281916`; final reviewed feature head `cc53b16b43a733460760185ff6ab6839cf4a8f92` is merged here as second parent. B04a merged at `b6cf79e54d3deabf8caade3aad9dea9c63a36672`, including reviewed feature commit `eed88b68b9bc015aa855e1081607f5e83e4311c2`. B04a adds canonical Journey batch planning and store/workspace integration, with 10 focused planning tests. Its worker reported typecheck/lint/95 unit tests/build before its final repair, followed by typecheck/lint and 10 focused tests on the final feature tip. B03 has 975 concepts, 302 edges (259 required, 38 helpful, 5 related), and an 88-entry practical index; its prior branch passed the 83-test suite before last source review and 8 focused catalog tests after it. A wording-only B03 change was not retested separately. The current non-FF integration merge is `2026810594bf1889f439da1a5d32741cf1230765`. Combined checks passed: `npm run typecheck`, `npm run lint`, `npm test` (15 files, 98 tests), and `npm run build`; `git diff --check` passed. The build warns about the large main JavaScript chunk (~1.16 MB minified). No broad browser suite was run. Main was verified unchanged at `218c574bd2078c671bec02db748a744909d21ae7`.

## B04b canonical Journey batch UI

- B04b started from the verified B04a integration candidate and was pushed as `feature/journey-canonical-batch-ui` at reviewed feature head `f44b3a6ac485fd658cd9a5ac5a1aed8c6b82d5aa`. The non-fast-forward merge into the exact remote integration start `fd00f24bf6f3b98b34ce3a3617315445b4ed1767` is `ef38779b78d1b79c9016c1732766001f0c8a1aa2`. Its source diff from that start is limited to `src/journey-detail.tsx`, `src/journey-planning.ts` and `tests/journey-planning.test.ts`; B03 catalog and its supplementary teacher-guide link remain intact.
- The Journey batch UI keeps recovery and current-cycle revision work linked to canonical workload identity, offers independent Learning/Practicing separately, preserves raw date-only assignment fields, and shows an actionable warning when selected canonical or generic work becomes stale. Active canonical tasks are preferred over completed historical cycle tasks. Regression coverage includes raw records without a date key, retained `locked: false`, mixed generic purposes and active-versus-completed revision tasks.
- Final combined candidate checks: `npm run typecheck`, `npm run lint`, `npm test` (15 files, 102 tests), `npm run build`, and `git diff --check` all passed. An earlier standalone full run had one backup test time out; its targeted rerun passed (1 passed, 8 skipped), and the final combined full suite passed all tests. Build reports the existing large JavaScript chunk warning (~1.17 MB minified). No browser smoke was run: the local Firebase demo emulator cache was absent, and no environment setup churn was undertaken. Remote `main` was verified unchanged at `218c574bd2078c671bec02db748a744909d21ae7`.

## C01 atomic Focus completion

- C01 started from the verified integration SHA `68098f6622d46edd1c9541f9c251447a71b19422` and the exact reviewed feature head `7f9a031d2548ae606969648953bb9610e68e76fb`. Its non-fast-forward integration merge is `19ac9d804d4bb33e55afb6b27c7f67271cd70abb`. Source changes are limited to `src/focus-finish.ts`, `src/focus.tsx`, `src/timer.ts` and `tests/focus-finish.test.ts`.
- Ordinary Focus completion freezes a canonical bundle of measured session plus eligible optional topic/plan changes and saves it atomically with expected baselines. Retries reuse the frozen bundle; they do not rebuild from current state. The measured-only recovery action saves the frozen session alone, recognizes already-saved/conflicting session identities and leaves optional records unchanged. Older already-saved legacy sessions remain unchanged; a topic learning-status update can be reviewed and applied separately.
- Combined integration checks passed: `npm run typecheck`, `npm run lint`, `npm test` (16 files, 107 tests), `npm run build`, and `git diff --check`. The feature worker reported typecheck/lint, 103 tests and build passing. Build retains the large main JavaScript chunk warning (~1.18 MB minified). No browser smoke was run; browser behavior remains unverified. `main` was rechecked at `218c574bd2078c671bec02db748a744909d21ae7`.

## C03 daily revision capacity consistency

- C03 started from integration `fd00f24bf6f3b98b34ce3a3617315445b4ed1767`; feature branch `feature/today-revision-capacity` is pushed at `57335b24f2c47c6f2a8de88f18984b0217b91058`. Integration was re-fetched and verified at the authorized start `180aaee48d3cfcc4314c0fa2e669daf89e2bf358` before a non-fast-forward merge; local merge candidate is `847f16a`.
- Review-budget suggestions now continue scanning after the first oversized due review, preserve that first overflow for explicit manual start, and still suggest later due reviews that fit. Confirmed zero focus-budget days and unconfirmed routine rest days show zero suggestions with due reviews still available manually. Temporary current-time capacity limits do not suppress the daily budget. Manual starts use the same `useFocusLink`/`useStartFocus` cycle-aware path as ordinary due-review rows.
- Targeted verification on the feature branch: `tests/al.test.ts` (13/13), typecheck and lint passed. Combined required checks on the merge candidate are recorded after execution below. No browser smoke or deployment was run.
- Combined merged-candidate verification: `npm run typecheck`, `npm run lint`, `npm test` (16 files, 110 tests), and `npm run build` all passed; build retains a large JavaScript chunk warning (~1.18 MB minified). `git diff --check` passed. Main remains `218c574bd2078c671bec02db748a744909d21ae7`.

## C02 pending paper marks

- C02 feature head `feature/pending-paper-marks` = `4295eaf3c261b8112149babb76f5886a3ac54cc1` was reviewed and merged non-fast-forward into the exact C03 integration tip `59d93c048757edd8227422952ea517a9a99ec097`. The C02 merge commit is `c8feec3c6e3a7d8d35ad871e4478e4ae97538168`; its tree is identical to the reviewed feature tree. The merge preserves the C03 integration commit as an ancestor.
- C02 adds a shared pilot-gated PendingMarksPanel on the Planner and Today surfaces, plus a pure pending-marks selector. It keeps pending results separate from academic study workload and preserves existing edit actions for assessments and legacy written-paper occurrences. Today retains C03's review capacity behavior and ranking; attention rows gain an expandable view beyond five. The Journey browser test now follows explicit batch planning and retains the Open in Studies assertion.
- Verification was run on the exact feature tree before merge: `npm run typecheck`, `npm run lint`, `npm test` (17 files, 116 tests), `npm run build` and `git diff --check` passed. No redundant full checks were repeated because the merged source tree is identical. Targeted browser evidence ran against code SHA `1999056022993107e94b2d49bcd5fa1bb0209908` on demo project `demo-studyforge`, using `/usr/bin/chromium` and isolated emulator cache `/tmp/studyforge-firebase-emulators`, with this exact command: `FIREBASE_EMULATORS_PATH=/tmp/studyforge-firebase-emulators STUDYFORGE_CHROMIUM=/usr/bin/chromium INK_TEST_PATTERN='Academic Journey opens from Studies|offline timer keeps a frozen finish' npm run test:e2e`. Playwright reported 2 passed: `Academic Journey opens from Studies and plans a concept once` (11.5s) and `offline timer keeps a frozen finish and saves when reconnected` (7.5s). The overall command exited 2 after both tests passed, during Firebase CLI teardown; output reported a failed CLI update/config-store access check and `Error: An unexpected error has occurred`. This is targeted functional evidence, not a clean full-browser-suite pass. Latest integration `2078a51f9e80b14ffe3fa9915400062a99332301` was verified as documentation-only after the tested code SHA: differences were limited to `docs/ACADEMIC_SYSTEM.md`, `docs/DATA_MODEL.md` and this ledger; a source/test diff check found no changes. No production or live records were used. Build retains the large JavaScript chunk warning (~1.18 MB minified). `main` remains unchanged at `218c574bd2078c671bec02db748a744909d21ae7`.

## C05 Notebook classification summary

- C05 feature `feature/notebook-classification-summary` at `18afa0fb6931a3039dce79b567b7a2821b6429c4` was merged non-fast-forward into the verified integration tip `a602cf76372b8c983cd7b7cbf393035cb10f726b` as `fbdcea62ec8eb47b42930cd4c4802dfad1021d21`. The merge's source diff is limited to `src/notebook-data.ts`, `src/notebook.tsx` and `tests/notebook.test.ts`; C02 and C03 changes remain preserved.
- The feature worker's focused Notebook tests passed (5/5). Combined integration checks passed: `npm run typecheck`, `npm run lint`, `npm test` (17 files, 117 tests), `npm run build`, and `git diff --check`. The build retains the large main JavaScript chunk warning (~1.18 MB minified). No broad browser suite was run. `main` was verified unchanged at `218c574bd2078c671bec02db748a744909d21ae7`.

## A05 academic system contracts

- Docs branch `docs/academic-system-contracts` at `7dc863fb110eacec07017bb4a0a627e16612063f` was verified against remote integration `1999056022993107e94b2d49bcd5fa1bb0209908` and merged non-fast-forward here as `d621b1f2b0e6f6634e894b3effe3f6841550a58b`. Its source diff is documentation only: `docs/ACADEMIC_SYSTEM.md`, `docs/DATA_MODEL.md`, and this ledger. No code or tests changed; no tests were repeated. The C05 code candidate at `1999056` had already passed typecheck, lint, build and 117 unit tests as recorded above. A separate focused browser smoke on the identical code SHA was still running at this ledger update; no result is claimed here.

## Design system guide

- `docs/design-system` feature head `f88db41f388b3eb0594823868e53f24781905567` was merged non-fast-forward into integration `38de86b6d02d80e07afe8e61768a330168c4bec8` as `f7545caa595951ee51902ef650b3a6faa294410e`. The guide documents existing shared theme tokens, route character, control/layout conventions, and design direction. It explicitly records that broad dark-mode, screen-reader, forced-colors, and mobile release validation is incomplete; its responsive and accessibility notes describe implementation rather than verified device coverage. Only `docs/DESIGN_SYSTEM.md` was added by the feature merge. No source or test changes were introduced and no checks were repeated for this docs-only change. The prior C02 targeted browser evidence and its teardown caveat above remain applicable. `main` remains `218c574bd2078c671bec02db748a744909d21ae7`.

## Product and development guides

- Feature `docs/product-development-guide` at `d2d0181d2aa2b5e028004c9aeba8880cf1f4d35d` was merged non-fast-forward into exact integration base `7069f2f42b46528f46e6eeb160cba457572e65ee` as `618da615896f3ed097248e08af7ea443feaea8e3`. The merge adds only [PRODUCT.md](PRODUCT.md) and [DEVELOPMENT.md](DEVELOPMENT.md), including product boundaries, Windows PowerShell candidate-review commands, and the recorded verification caveats. Application source and tests remain identical to `1999056022993107e94b2d49bcd5fa1bb0209908`; no tests were repeated for these docs-only changes. The recorded candidate evidence remains 117 unit tests and core checks passed, two focused browser tests passed with the overall Firebase CLI exiting 2 during teardown. `main` remains `218c574bd2078c671bec02db748a744909d21ae7`.

## Recurring workload projection clarification

- Source review at integration `eeeb460a829826ddbf19d80ee6009c7b03019937` confirmed recurring pending work enumerates each relevant explicit rule date from `rule.from` through the earliest of `rule.until`, the day before the next rule starts, and today plus six days; persisted effective occurrence dates are also included. The prior “bounded near-term horizon” description incorrectly implied historical virtual occurrences might disappear solely because they were old. The actual concern is potentially long historical expansion and the fact that edits to a series rule can alter derived virtual history. Unknown attendance and outcomes remain unknown; no evidence is fabricated. `ACADEMIC_SYSTEM.md` and `DATA_MODEL.md` were corrected. Documentation only; no source or test changes and no checks were repeated. `main` remains `218c574bd2078c671bec02db748a744909d21ae7`.

## Next candidate prepared locally (not pushed)

- Starting from verified remote integration `0fc31617e4436fc820874376b7dcc4d236664845`, B05 feature `feature/prerequisite-evidence-tranche` at `dd9abc1a6cd78fd7e41c6b7bb3abbaa2902e76ba` was merged locally as `6050e664302e36902338715230036e2e37654c0f`. It updates the bounded Journey graph/docs and focused tests. The catalog remains 975 concepts, with 356 inferred links (271 required, 80 helpful, 5 related); these are not official prerequisites and full dependency coverage remains incomplete.
- C06 feature `feature/recurring-work-evidence` at `b295acfc2d67a41ea962065f12e58c64dcbd845e` was then merged locally as `2c004d781d8ee1bc72714b2533914879df4b3ded`. It preserves explicit historical rule-date enumeration and stable original occurrence IDs, adds indexed relevant-series/recording-session lookup, and labels historical virtual required recordings and papers `Outcome unrecorded · …`. It does not create attendance, marks, sessions, or outcomes. Optional virtual recordings remain excluded unless explicitly placed or partial. Focused recurring workload tests include schema-valid written/skipped/cancelled paper records and completed required-recording records.
- Combined local candidate checks passed: `npm run typecheck`, `npm run lint`, `npm test` (17 files, 119 tests), `npm run build`, and `git diff --check`. Build retains the large JavaScript chunk warning (~1.20 MB minified). No browser tests were run for this candidate. The two previously recorded browser scenarios apply to the older source/test tree at `1999056022993107e94b2d49bcd5fa1bb0209908`, not this candidate. The candidate has not been pushed: remote integration remains `0fc31617e4436fc820874376b7dcc4d236664845`; `main` remains `218c574bd2078c671bec02db748a744909d21ae7`.

## C07 linked session history and C08 exam review priority

- C07 feature `feature/session-history-integrity` at `711351315a7786e10c2a17a024ff2a70ae68676d` was merged non-fast-forward into the candidate as `306dc2a15974c34c465f51fae290c8e58a80556f`. Generic session edits preserve linked topic, purpose, classification, timing, and academic links, with submit-time enforcement. Notes and valid measured-duration corrections remain possible; changing duration removes precise intervals only after confirmation and cannot exceed the original paused window. Review-linked sessions route to topic review history instead of generic deletion; other linked-session deletions warn about lost credit and derived completion.
- C08 feature `feature/today-exam-review-priority` at `c987904f261a3d45e8b9084f5bf5d3cb21d17c9e` was merged afterward as `88da8b49352c9b8dcacad57f369209ee1147c86f`. Due reviews are ordered using matching, explicitly dated confirmed and tentative exam date/scope within the 21-day horizon, then existing due-date order; it does not change academic workload.
- Combined candidate checks passed: `npm run typecheck`, `npm run lint`, `npm test` (19 files, 134 tests), `npm run build`, and `git diff --check`. Build retains a large JavaScript chunk warning (~1.20 MB minified). No new browser tests were run. The earlier two browser scenarios remain evidence only for source/test tree SHA `1999056022993107e94b2d49bcd5fa1bb0209908`, not this candidate. `main` remains unchanged at `218c574bd2078c671bec02db748a744909d21ae7`.

## 04:00 candidate scope and remaining risks

- Candidate includes the integrated foundation, bounded Journey curriculum graph, canonical workload and Focus completion contracts, Today/Planner review capacity and pending-mark queue, and independent versus recorded Notebook time labels. Documentation now describes the implemented data and transaction boundaries.
- The candidate is not a broad release clearance: broad browser coverage and mobile validation remain incomplete; dark-mode and persistence behavior have not had dedicated release-wide validation; R16 Studies synchronization risk remains unresolved; Journey curriculum coverage and inferred prerequisite research are incomplete. No production authentication/data change or deployment was performed.
