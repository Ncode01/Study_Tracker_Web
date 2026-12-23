# Trululu academic data model

## Records and identity

| Record | Authoritative facts |
| --- | --- |
| Subject and topic | Four A/L subject IDs and existing topic IDs are preserved. Topics retain their parent, personal learning state, saved prerequisites and optional revision state. Combined Mathematics combines the Pure and Applied routes for reporting. |
| Curriculum catalog | The bundled NIE 2017 catalog defines stable Journey keys, ordered syllabus sections, application-level subtopics and concepts, source links, and selected verified alternate labels. Its typed relationships hold direction, kind, explanation and provenance. The catalog is available with an empty workspace. |
| Commitment and lesson | Commitment rules and occurrence overrides define actual Planner dates. Dated coverage, attendance and recovery come from existing lessons and their linked occurrences. |
| Task and session | A planned topic uses the standard task subject, topic and purpose fields. Focus can retain the linked task ID. Sessions record actual time and continue to use existing accounting and classifications. |
| Assessment and review | Journey reads linked assessments, review events and the topic's existing revision schedule. Focus and Studies own review and enrollment mutations. |

## Journey compatibility

- The optional topic field `curriculumKey` uses `nie-al-2017/<catalog key>` for newly tracked concepts. The workspace assigns a deterministic, Firestore-safe topic ID. The static catalog, layout and dependency edges create no Firestore documents.
- Journey first resolves explicit keys. It can then map a uniquely named unit and a uniquely named active leaf under a matched unit, using a small set of aliases for the starter outline. Ambiguous matches stay separate and appear for review. Other active topics remain accessible through their saved hierarchy and IDs.
- Opening Journey changes no records. Tracking or planning an unmapped concept creates a normal study topic. A historical leaf at chapter scope keeps its ID, references and evidence. Learning, coverage and revision evidence is shown where it was recorded and never copied to new descendants.
- The graph incorporates saved `prerequisiteIds`. A curated required edge that would conflict with saved ordering is exposed as a non-blocking related concept. Readiness and impact are computed when read.
- Planning previews the date, duration and order, skips equivalent open tasks already visible in the workspace, and saves new topics and tasks together through the workspace transaction. Existing tasks and placements retain their IDs and dates.
- Version 3 backup shape, restore validation, Firebase owner rules and IndexedDB configuration are inherited from the workspace.

See [Academic Journey](ACADEMIC_JOURNEY.md) for sources and current coverage.
