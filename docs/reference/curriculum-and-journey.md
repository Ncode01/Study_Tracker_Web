# Curriculum & Academic Journey

Academic Journey maps the Sri Lankan **NIE GCE A/L 2017** syllabus (used for the A/L 2028 cohort under the Ministry of Education reform timeline) as a static, explorable prerequisite atlas — completely separate from personal learner records.

## Source Files & Byte-for-Byte Parity

All **6 curriculum files** live in two locations and **must remain byte-for-byte identical**:
- Web: `src/journey-*.txt` (loaded raw by `src/journey-catalog.ts`)
- Android: `apps/android/assets/curriculum/journey-*.txt` (parsed off the main isolate in `apps/android/lib/models/journey_catalog.dart`)

| File | Current Scope (verified from source) |
| --- | --- |
| `journey-physics.txt` | **11 units**, 63 lesson lines, 371 concepts |
| `journey-chemistry.txt` | **14 units**, 69 lesson lines, 331 concepts |
| `journey-pure.txt` | **26 units**, 27 lesson lines, 166 concepts |
| `journey-applied.txt` | **19 units**, 19 lesson lines, 117 concepts |
| `journey-dependencies.txt` | **878 edges** (`>` required: 471, `+` helpful: 402, `~` related: 5) with optional NIE PDF URLs |
| `journey-term2-notes.txt` | **371** Grade 12 Terms 1–2 per-concept metadata rows (objective, relationships, conditions, prerequisite disposition) |

Total catalog lines across the four subjects: **70 units**, **178 lesson rows**, **985 concepts** (parsed with `curriculumVersion = "nie-al-2017"` and `weightVersion = "nie-2017-periods-2"`).

> Run a hash check after any edit to ensure `src/journey-*.txt` and `apps/android/assets/curriculum/journey-*.txt` match identically.

## Official NIE Sources

- [Physics syllabus (2017)](https://nie.lk/pdffiles/tg/AL_Syl%20Physics2017.pdf) · [Grade 12 teacher guide](https://nie.lk/pdffiles/tg/eGr12TG%20Physics.pdf#page=31) · [Practical handbook](https://nie.lk/pdffiles/other/eALOM%20PysicsPracBook.pdf)
- [Chemistry syllabus](https://nie.lk/pdffiles/tg/eALSyl%20Chemistry.pdf) · [Teacher guide](https://www.nie.lk/pdffiles/tg/eALTG%20Chemistry.pdf) · [Practical handbook](https://nie.lk/pdffiles/other/eALOM%20Chemistry%20Practical%20Handbook.pdf)
- [Combined Mathematics syllabus](https://nie.lk/pdffiles/tg/eALSyl%20ComMaths.pdf) · [Grade 12 teacher guide](https://nie.lk/pdffiles/tg/eGr12TG%20Com%20Maths.pdf)
- [NIE resource & practical index](https://nie.lk/showom) · [Sinhala resource index](https://nie.lk/showom2)
- [Ministry of Education reform timetable](https://edureformfact.moe.gov.lk/facts/under-the-new-education-reforms-in-which-years-will-the-gce-ordinary-level-and-advanced-level-examinations-be-held-for-the-first-time-and-wh)

## Grade 12 Terms 1–2 Suggested Boundaries

| Subject | Term 1 lesson keys | Term 2 lesson keys |
| --- | --- | --- |
| Physics | `1.1–1.5`, `2.1–2.5` | `2.6–2.8`, `3.1–3.5` |
| Chemistry | `1.1–1.5`, `2.1–2.3`, `3.1–3.3` | `4.1–4.5`, `5.1–5.4`, `6.1–6.6` |
| Pure Mathematics | `1.1–1.2`, `2.1–2.2`, `8.1–8.2`, `17.1–17.2`, `9.1–9.4`, `11.1`, `4.1–4.3`, `10.1–10.4`, `5.1`, `6.1`, `7.1–7.3`, `9.5` | `3.1–3.2`, `12.1–12.3`, `11.2`, `13.1–13.8` |
| Applied Mathematics | `1.1–1.4`, `2.1–2.3` | `2.4–2.7`, `3.1–3.3` |

Pure Mathematics `11.1` and `11.2` share one catalog lesson key across Terms 1 and 2. Differentiation, projectiles, three-force equilibrium, friction, plane relative motion, and Newton's laws begin in Term 3.

## Reconciled Period Weights

Shared between `src/curriculum-weights.ts` (Web) and `CurriculumPeriods` in `apps/android/lib/models/curriculum_analytics.dart` (Android):

- **Official totals:** Physics `600` periods, Chemistry `600` periods.
- **Physics `2.7` (fluid statics):** Uses the `12`-period residual of the Mechanics unit; corroborated by the Grade 12 Physics teacher guide because the English syllabus body omits `2.7`.
- **Chemistry Unit 1 (atomic structure):** Summary lists `35` unit periods while detailed rows sum to `33`; projected weights scale proportionally to conserve `35` while keeping original row values visible. Grade 12 Chemistry Units 1–6 reconcile competency-level lessons/pools (`chemistryLessons`, `chemistryPools`).
- **Applied Mathematics Term 1:** Detailed competency rows (`14` + `11` = `25`) are used; the summary table prints `24`.
- **Equal concept shares:** Provisional subdivisions of cited allocations; later science scope uses published unit totals where detailed splits remain unreconciled.

## Graph Semantics & Invariants

- Readiness, recovery, and future impact traverse a **single subject route** (cross-subject edges appear only in the exploration layer).
- `Practicing` and `Confident` meet the prerequisite readiness threshold; untracked topics remain `unknown`.
- Required (`>`) edges are validated for **no cycles**, unique pairs, valid endpoints, and no self-loops/reverse pairs (`tests/academic-journey.test.ts`).
- Dependencies are **pedagogical inferences** from NIE content — not official prerequisite declarations.
- Catalog membership never creates personal topics, tasks, attendance, or mastery evidence.

## Known Curriculum Research Gaps

- Not every concept has a fully audited direct prerequisite set (`prerequisiteResearchStatus` remains `unresolved` unless explicitly reviewed).
- **Chemistry:** Unit `14.8` competency unresolved; term-table vs detailed-syllabus placement differs for Unit 10; detailed scope for Arrhenius kinetics and molar conductivity unconfirmed.
- **Applied Mathematics:** Detailed statistics verifies through competency `5.5` (Z-score `5.4`, Pearson skewness `5.5`); term-table extension `5.6–5.9` remains unresolved.
- **Pure Mathematics:** Non-integer binomial convergence and complex roots remain extensions/unresolved.
- **Sinhala labels:** Partial verified coverage (45+ labels from NIE Sinhala resources in Terms 1–2); missing labels remain explicitly unresolved.
