# Architecture

React, strict TypeScript, React Router, and Vite serve a static web app on Firebase Spark. React Hook Form and Zod handle form data, Recharts renders charts, and Zustand persists the active timer and finish draft by UID. Markdown uses safe rendering.

## Storage and sync

Private records live at `users/{uid}/records/{id}`. The two configured password accounts each use one collection listener with pending-write and cache metadata. The startup read covers the whole workspace. A server-confirmed empty collection seeds four stable subject IDs. Invalid documents are isolated and available in a raw recovery export.

Firestore uses a persistent IndexedDB cache. Cached data remains readable when offline. Writes and transactions require a connection, and the timer continues locally. Cached data remains on the device after sign-out until the site's data is cleared.

## Backup and recovery

Settings exports version 2 and accepts versions 1, 2, and 3. Exports use version 3 when the preferences record contains personal routine or day-override data, preserving those fields for older clients that do not understand the extension; other exports remain version 2. Export and preview share the 30 MB UTF-8 limit, 20,000-record schema limit, and relationship checks. When a file is oversized or contains unresolved relationships, Settings downloads the original readable records as a recovery file and reports the limitation. Unreadable Firestore documents have a separate raw export.

Restore requires an empty workspace, unchanged default subjects, or records already identical to the selected backup. Merge imports into an existing workspace. In either mode, identical records need no write and differing records with the same ID stop preflight. A changed default subject with the same ID is also a conflict. Restore preserves overlapping sessions, retired planner links, and existing unavailable assessment links with warnings. Time totals still count every saved session and may count overlapping minutes twice. Merge rejects incoming conflicts and anomalies before writing. Invalid curriculum and revision relationships are reported by record ID. Restore saves independent valid records and leaves the unresolved originals in the selected file.

Confirmation takes a server snapshot before writing. Import groups are insert-only, contain at most 400 records, and compare applicable linked records in each transaction. Each group commits atomically. The UI reports confirmed writes, and previewing the original file again recognises records already present. A linked revision history above 400 records remains unresolved because it cannot be inserted as one group. Keep that history in the original file.

## Consistency and calculations

Lessons, exam scopes, topic reviews, milestones, current assessment topic selections, and purpose-linked sessions require leaf topics. A/L tasks with a topic also require a leaf. Optional context on blocks, notes, mistakes, retests, and legacy records can refer to a topic in the same track. An explicit subject must agree with the topic's subject. Parent links require the same subject and track, and archiving a chapter includes its descendants.

- Topic edits merge editable fields against the loaded draft. A topic with recorded activity or references keeps its subject and track. Renaming, reordering, and reparenting within the subject still work under the hierarchy rules. Settings lists existing inconsistent links, and coverage and exam metrics filter by academic context.
- Revision transactions compare the expected sequence and use a stable event ID. They update the schedule, review event, and optional focus session together.
- Deleting an assessment atomically detaches its mistakes and stores the former assessment ID and title on each mistake. Retests still link to the original mistake. Legacy orphan links remain editable and appear as unavailable. A deletion that would exceed the transaction limit leaves the assessment and mistakes intact.
- The timer uses a monotonic clock and preserves a frozen finish on retry. Session overlap is checked against the loaded workspace. Two distinct sessions started on separate devices can still overlap. Time across Colombo midnight is apportioned by the recorded session window.
- Coverage counts explicit leaf IDs, while catch-up preserves attendance. Exam scope stores explicit IDs and flags unavailable references. Exam confidence and review intervals use self-reported outcomes and configurable rules.
- Results and totals use recorded sessions and assessment scores. Combined Mathematics sums the two subjects without adding extra time to the workspace total.

### Relationship transactions

The Firestore web SDK reads discovered documents by ID inside a transaction. A server query outside the transaction can miss a record inserted after the query. The app reads owner-only version documents under `users/{uid}/relationshipVersions` before such queries. Competing writers stamp the same scope. There are 32 buckets each for curriculum trees, topic references, and assessment references. These records contain random stamps and are outside the records listener and backup. Text edits and unrelated record writes usually need no marker.

| Operation | Read and write set |
| --- | --- |
| Move, reparent, archive, or delete a topic | Read the changed records, subject tree versions, and affected reference versions. Discover the subject trees and inbound references. Commit hierarchy changes and tree version stamps together. |
| Add a topic association or revision | Read target topics and, for leaf-only activity, tree versions before checking for children. Write the activity and topic reference version together. Revision also writes the topic schedule. |
| Delete or change an assessment's context | Read the assessment and its reference version, then discover and read linked mistakes. Deletion writes the detached mistakes and removes the assessment together. |
| Link a mistake | Read the assessment and write the mistake and assessment reference version together. |
| Import | Read incoming IDs and applicable preflight dependency records in each group. Use the same topic and assessment guards for new associations. |

This protects the updated repository's competing writes. Older clients and direct record writes that bypass the markers can still introduce inconsistent relationships. Deployment must include the client and the owner-only marker rules together. Imports can overlap an unrelated workspace edit between groups. Distinct sessions can still overlap if both clients validate against snapshots taken before either write. A future session-overlap policy would need a scoped check shared by ordinary sessions and merge imports. These guards do not coordinate Planner time-slot insertion or solve the pre-existing Studies synchronization issue.

## Trululu pilot

The authenticated account selects a presentation profile. Firebase password authentication and owner-scoped rules still determine access. Both presentations share one records listener, the same UID-scoped timer and the existing review transactions.

A task may carry a dated slot and lock. A linked legacy block takes precedence. Calendar time is counted in half-open Colombo minutes. A planner day stores explicitly confirmed availability. A milestone has a due date and optional topic scope. Neither planning nor completion creates study time. The monthly grid splits focus proportionally across midnight using the session wall interval because pause segments are unavailable.

Nadula's A/L profile may save one personal routine and date-keyed day-type overrides on the existing owner-scoped `al-preferences` record. The default school routine is shown as editable suggestions and is not persisted until saved. Routine windows are potential availability; existing non-study commitments are clipped and merged before free time is calculated. Neither a routine nor an override creates attendance, lessons, study sessions, or confirmed planner availability. Only explicit `plannerDay` records authorize replanning. Confirmed dates are not rewritten when routine preferences change. Hesara's Settings profile does not expose or receive these defaults.

Replanning checks the current snapshot and time, then compares captured documents before writing up to 100 changes in one Firestore transaction. A different device can still insert a previously unseen block between the snapshot and commit. Check overlapping times in the agenda after sync. Simultaneous distinct study sessions on separate devices can also overlap. This is a personal planner without a distributed calendar lock.

## Notebook projection and writes

Notebook indexes curriculum mapping, source coverage, learning transitions and reviews once per workspace projection. It reuses the existing listener and saves no derived chart totals. A baseline save checks the authoritative topic snapshot under the existing agenda version guard. Learning evidence shares the topic, Focus or review transaction. Target definitions are append-only records with stable scope. Capacity and scenarios run locally. Planner proposal writes pass through the existing canonical planning transaction. See [Notebook Intelligence](NOTEBOOK_INTELLIGENCE.md).
