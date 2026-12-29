# ADR-0001: Firebase Spark & Single-Listener Owner-Only Sync

- **Status:** Accepted

## Context

StudyForge is a personal academic workspace for two provisioned learners (`nadula`, `hesara`), not a multi-tenant SaaS. Operating cost must remain zero (Firebase Spark free tier), with strong account isolation and minimal Firestore read/write usage.

## Decision

- Stay on **Firebase Spark** with Email/Password auth (`public signup disabled`) and **no Cloud Functions** or paid runtime AI services.
- Store all learner records in a single flat owner-scoped collection: `users/{uid}/records/{recordId}`.
- Attach **one live collection listener** per signed-in client (both Web `cloudRepository` and Android `FirestoreRecordRepository`). Derive views, analytics, and indexes locally in memory instead of issuing repeated queries.
- Enforce owner-only access in `firestore.rules` with deploy-time UID allowlist substitution (`scripts/deploy.mjs`) — checked-in rules deny access by default.
- On the Web client, coordinate cross-record relationship invariants (curriculum trees, topic references, assessment references, planner agenda) using bucketed optimistic-concurrency version stamps under `users/{uid}/relationshipVersions/{bucket}` inside Firestore transactions, rather than adding server-side code.

## Consequences

- Zero ongoing infrastructure cost and simple backup/export (`users/{uid}/records` maps directly to Backup v3).
- Startup read cost and in-memory projection work scale with a learner's total record count.
- Cross-device coordination relies on optimistic transactions and version stamps; older clients or direct writes that bypass `relationshipVersions` can still create inconsistent links.
- Do **not** introduce Blaze-only features, extra listener collections, or public signup without a superseding ADR and explicit user approval.
