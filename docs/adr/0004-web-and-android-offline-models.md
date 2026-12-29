# ADR-0004: Divergent Web vs Android Offline Persistence Models

- **Status:** Accepted

## Context

Older documentation stated that StudyForge uses a local IndexedDB demo database on Web. In reality, Web and Android serve different offline use cases: Web is an authenticated browser workspace backed by Firebase Hosting, while Android is a mobile companion that must still open and work offline even when `--dart-define` Firebase credentials are absent.

## Decision

- **Web (`src/`):** No standalone demo database. Requires Firebase Auth (email/password) and uses Firestore's built-in `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` (IndexedDB offline cache) for read-only offline viewing. Writes require connectivity. Ephemeral UI state (active timer, finish drafts, note drafts, tab ownership via Web Locks) uses `localStorage`/`sessionStorage`. Automated E2E tests use local Firebase Auth/Firestore emulators (`demo-studyforge`).
- **Android (`apps/android/`):** Dual repository architecture behind `RecordRepository`:
  - **Cloud mode** (Firebase `--dart-define` provided): `FirestoreRecordRepository` with `persistenceEnabled: true`.
  - **Local mode** (Firebase config omitted): `LocalRecordRepository` backed by an atomic JSON file store initialized with the 4 canonical A/L 2028 subjects and zero fabricated study records, supporting Backup v3 import/export.

## Consequences

- Avoids maintaining a duplicate IndexedDB sync engine on Web while preserving reliable offline reads and local timer crash recovery.
- Enables standalone offline Android development, testing, and usage without exposing secrets or fabricating data.
- Agents must **not** try to add a local IndexedDB demo mode to `src/` or remove `LocalRecordRepository` from `apps/android/`.
