# Architecture Decision Records (ADRs)

Short, immutable records capturing *why* StudyForge made key architectural choices. Future contributors and AI agents should read relevant ADRs before proposing changes that might undo these trade-offs.

## Index

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-firebase-spark-single-listener.md) | Firebase Spark & single-listener owner-only sync | Accepted |
| [0002](0002-shared-schema-contract-and-parity.md) | Shared schema contract & cross-platform parity | Accepted |
| [0003](0003-evidence-only-study-accounting.md) | Evidence-only study accounting & `Asia/Colombo` boundaries | Accepted |
| [0004](0004-web-and-android-offline-models.md) | Divergent Web vs Android offline persistence models | Accepted |

## Rules for New ADRs

- Number sequentially (`0005-short-slug.md`).
- Keep concise: **Status**, **Context**, **Decision**, **Consequences**.
- Never silently rewrite an accepted ADR's decision — add a new ADR and mark the old one `Superseded by ADR-XXXX`.
