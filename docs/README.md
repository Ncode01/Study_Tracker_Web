# StudyForge Documentation

Structured, code-verified system of record for both humans and AI coding agents. Organized by **Diátaxis** purpose: operational guides, factual reference, and immutable architecture decision records (ADRs).

> AI agents: start with root [AGENTS.md](../AGENTS.md) and [llms.txt](llms.txt). Read only the specific doc needed for your task.

## Guides (Task-Oriented)

- [Development & testing](guides/development.md) — Node 22.12+, Java 21, Playwright, Firebase emulators, Android Flutter setup, verification commands.
- [Firebase setup & deployment](guides/firebase-and-deployment.md) — Spark project config, `.env.local`, UID placeholders, `firestore.rules`, Hosting deploy, Android `dart_defines.local.json`.
- [Version control & delivery](VERSION_CONTROL.md) — Branching, single checkout, small conventional commits, release tags, secrets safety, Pixel delivery check.

## Reference (Fact-Oriented)

- [Product & features](reference/product-and-features.md) — Product principles, accounts/profiles, and current Web & Android feature inventory.
- [Architecture](reference/architecture.md) — Dual-client architecture, Firestore single-listener sync, `relationshipVersions` guards, Backup v3, and known architectural limits.
- [Data model & accounting](reference/data-model.md) — 27 record kinds (`shared/schema/contract.json`), identities, lifecycle, study classification, exact interval clipping, overlap deduplication.
- [Curriculum & Academic Journey](reference/curriculum-and-journey.md) — NIE A/L 2017 syllabus files, parity invariant, concept/edge counts, Term 1–2 boundaries, reconciled period weights, research gaps.
- [Notebook & analytics](reference/notebook-analytics.md) — Web `NotebookIntelligence` (targets, evidence transitions, deterministic forecasts) and Android Journal/Catch-up analytics (`CatchUpAnalytics`, pace charts).
- [Mobile app (Android)](reference/mobile-app.md) — Flutter `apps/android/` structure, 5-tab navigation, lean 2-tab Studies, Planner timeline, notifications, local vs cloud repositories.
- [Design system](reference/design-system.md) — Active Web CSS tokens, Android `TrululuColors`, typography, chart conventions, and Stitch v1/v2 references.

## Planning & Backlog

- [Engineering backlog](BACKLOG.md) — Prioritized, code-verified P0–P3 findings, parity gaps, and recommended execution order.

## Architecture Decision Records (`adr/`)

Immutable records explaining *why* core decisions were made so future contributors and agents do not accidentally undo them:

- [ADR index](adr/README.md)
- [0001 — Firebase Spark & single-listener owner-only sync](adr/0001-firebase-spark-single-listener.md)
- [0002 — Shared schema contract & cross-platform parity](adr/0002-shared-schema-contract-and-parity.md)
- [0003 — Evidence-only study accounting & Asia/Colombo boundaries](adr/0003-evidence-only-study-accounting.md)
- [0004 — Divergent Web vs Android offline persistence models](adr/0004-web-and-android-offline-models.md)

## Keeping Docs Accurate (Anti-Rot Policy)

1. **One fact, one home.** Never duplicate record schemas, token tables, or command recipes across docs — link to the canonical file (or to `shared/schema/contract.json`).
2. **Code changes update docs in the same commit.** Use this table when reviewing changes:

| If you change... | Update... |
| --- | --- |
| `shared/schema/contract.json`, `src/domain.ts`, `record_models.dart`, `firestore.rules` | `reference/data-model.md` (and `parity_fixtures.json`) |
| `src/journey-*.txt` or `apps/android/assets/curriculum/journey-*.txt` | `reference/curriculum-and-journey.md` (keep both dirs identical!) |
| `src/store.ts`, `src/backup.ts`, `record_repository.dart`, `timer-ownership.ts` | `reference/architecture.md` |
| `src/notebook-*.ts`, `curriculum_analytics.dart`, `analytics_charts.dart` | `reference/notebook-analytics.md` |
| `apps/android/lib/screens/*` or `lib/data/*` | `reference/mobile-app.md` (and `apps/android/AGENTS.md` if conventions change) |
| `src/*.css` or `apps/android/lib/theme/trululu_theme.dart` | `reference/design-system.md` |
| Package scripts, emulators, Firebase deploy, Flutter run flags | `guides/development.md` or `guides/firebase-and-deployment.md` |
| Fundamental architectural trade-off | Add a new file in `adr/` (never rewrite an accepted ADR) |

3. **No committed progress logs or prompt specs.** Track active work in branches, commit messages, PRs, or issues — not inside `docs/`.
4. **Never reference ephemeral commit SHAs or screenshot dumps** in evergreen reference docs.
