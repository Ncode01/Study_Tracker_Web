# StudyForge

Keep Firebase on Spark. Use the existing checkout, strict TypeScript, owner-only rules, and local IndexedDB for demo data. Never commit secrets or fabricate study records.

Always follow [docs/VERSION_CONTROL.md](docs/VERSION_CONTROL.md) on every run for branching, small conventional commits, tagging, and cleanup (never force-push `main` or delete unmerged branches without approval).

Before delivery:
- Web / shared: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` (use `npm.cmd` on Windows PowerShell).
- Android (`apps/android/`): run `flutter analyze` and `flutter test`, and when finished with Android edits, build and run the Flutter app on the connected Pixel device using `flutter run -d <pixel-device-id> --dart-define-from-file=dart_defines.local.json`.
