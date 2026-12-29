# ADR-0002: Shared Schema Contract & Cross-Platform Parity

- **Status:** Accepted

## Context

StudyForge ships two independent clients against the same Firestore collection: React/TypeScript on Web (`src/`) and Flutter/Dart on Android (`apps/android/`). Both also read the NIE A/L 2017 curriculum data and round-trip JSON v3 backups. Silent drift between TypeScript Zod schemas, Dart models, or curriculum `.txt` files would corrupt live records.

## Decision

- Maintain `shared/schema/contract.json` as the single machine-readable contract for schema version (`3`), all 27 record kinds, enums, timezone (`Asia/Colombo`), default subjects, and review intervals.
- Maintain `shared/schema/parity_fixtures.json` with synthetic v3 records validated automatically by **both** Vitest (`tests/schema-parity.test.ts`) and Flutter (`apps/android/test/models_parity_test.dart`).
- Keep the 6 curriculum source files (`journey-{applied,chemistry,physics,pure,dependencies,term2-notes}.txt`) **byte-for-byte identical** in `src/` and `apps/android/assets/curriculum/`.
- Keep optional client-specific extensions (e.g., Android's `lesson.caughtUpDates`) backward-compatible with `firestore.rules` and Web Zod strip mode.

## Consequences

- Both clients can safely sync live against the same `users/{uid}/records` collection and exchange Backup v3 exports losslessly.
- Schema or curriculum changes require touching both clients (or explicitly documenting optional backward compatibility) and running both test suites.
- `parity_fixtures.json` is strictly for automated tests and must never be loaded into a user's workspace as demo study history.
