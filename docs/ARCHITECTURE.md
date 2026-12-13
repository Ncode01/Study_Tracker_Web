# Architecture

React, strict TypeScript, React Router, and Vite serve a static web app on Firebase Spark. React Hook Form and Zod handle form data, Recharts renders charts, and Zustand persists the active timer and finish draft by UID. Markdown uses safe rendering.

## Storage and sync

Private records live at `users/{uid}/records/{id}`. The two configured password accounts each use one collection listener with pending-write and cache metadata. The startup read covers the whole workspace. A server-confirmed empty collection seeds four stable subject IDs. Invalid documents are isolated and available in a raw recovery export.

Firestore uses a persistent IndexedDB cache. Cached data remains readable when offline. Writes and transactions require a connection, and the timer continues locally. Cached data remains on the device after sign-out until the site's data is cleared.

Version 2 backups retain legacy records and accept version 1 imports. Preview reports existing IDs. Import validates the merged hierarchy and review graph, preserves linked history in atomic groups, and writes at most 400 records per group. If a group fails, the import reports what was committed so you can preview the same file again.

## Consistency and calculations

- Topic edits merge editable fields against the loaded draft. Revision transactions compare the expected sequence and use a stable event ID. They update the schedule, review event, and optional focus session together.
- The timer uses a monotonic clock and preserves a frozen finish on retry. Session overlap is checked against the loaded workspace. Two distinct sessions started on separate devices can still overlap. Time across Colombo midnight is apportioned by the recorded session window.
- Coverage counts explicit leaf IDs, while catch-up preserves attendance. Exam scope stores explicit IDs and flags unavailable references. Exam confidence and review intervals use self-reported outcomes and configurable rules.
- Results and totals use recorded sessions and assessment scores. Combined Mathematics sums the two subjects without adding extra time to the workspace total.

## Trululu pilot

The authenticated account selects a presentation profile. Firebase password authentication and owner-scoped rules still determine access. Both presentations share one records listener, the same UID-scoped timer and the existing review transactions.

A task may carry a dated slot and lock. A linked legacy block takes precedence. Calendar time is counted in half-open Colombo minutes. A planner day stores explicitly confirmed availability. A milestone has a due date and optional topic scope. Neither planning nor completion creates study time. The monthly grid splits focus proportionally across midnight using the session wall interval because pause segments are unavailable.

Replanning checks the current snapshot and time, then compares captured documents before writing up to 100 changes in one Firestore transaction. A different device can still insert a previously unseen block between the snapshot and commit. Check overlapping times in the agenda after sync. Simultaneous distinct study sessions on separate devices can also overlap. This is a personal planner without a distributed calendar lock.
