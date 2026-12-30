# StudyForge Version Control & Delivery Workflow

Follow this guide on every run to keep Git history clean, safe, and easy to work with across Web and Android.

## 1. Branching Model (`main` + short-lived branches)
- **`main`** is always the single source of truth for working, verified Web and Android code.
- Create short-lived branches only when starting a feature or fix:
  - `feat/<short-name>` (e.g., `feat/android-timer-polish`)
  - `fix/<short-name>` (e.g., `fix/catchup-target-save`)
  - `chore/<short-name>` (e.g., `chore/curriculum-periods`)
- **Delete every branch (local + remote) immediately after merging into `main`.** Do not leave long-lived `rhythm/*` or stacked feature branches around.
- Never force-push `main` or delete unmerged remote branches without explicit user approval.

## 2. Single Checkout
- Prefer working from a single checkout (`main` in the primary repo directory) rather than piling up extra Git worktrees.
- Before removing any extra worktree, confirm it has no uncommitted changes and no unignored/local secret files.

## 3. Small Conventional Commits
Commit right after each working feature or bug fix instead of leaving 15+ modified files uncommitted:
- `feat(android): ...` — new Android feature
- `fix(android): ...` — Android bug fix
- `feat(web): ...` / `fix(web): ...` — web app changes
- `feat(curriculum): ...` — shared NIE syllabus/period weight updates (`src/journey-*.txt` + `apps/android/assets/curriculum/`)
- `docs: ...` / `chore: ...` — documentation, tooling, cleanups

## 4. Release & Milestone Tags
Use annotated tags as restore points instead of keeping old branches:
```powershell
git tag -a android-YYYY-MM-DD -m "Short summary of verified build"
git push origin --tags
```

## 5. Secrets & Safety
- **Never** commit secrets or local env files (e.g., `apps/android/dart_defines*.json`, `.env.local`, `google-services.json`).
- Always inspect `git status` and `git diff` before staging.
- Never fabricate study records.

## 6. Verification & Pixel Run Before Delivery
- **Web checks & deploy** (when touching web/shared code or before merging to `main`):
  - `npm.cmd run typecheck`
  - `npm.cmd run lint`
  - `npm.cmd test`
  - `npm.cmd run build`
  - Deploy after web updates: `npm.cmd run deploy -- studyforge-web-spyem6`
- **Android checks** (when touching `apps/android/`):
  - `flutter analyze`
  - `flutter test`
  - **Build and run the Flutter app on the connected Pixel device** with Firebase config:
    ```powershell
    flutter devices
    Push-Location apps\android
    flutter run -d <pixel-device-id> --dart-define-from-file=dart_defines.local.json
    ```
- **Docs-only changes:** verify all internal relative links resolve cleanly, run `git status` / `git diff --stat`, and confirm no code/schema files were unintentionally touched.

## 7. Daily Cheat Sheet
```powershell
# Start work
git checkout main
git pull
git checkout -b fix/my-change

# Save work
git status
git add <files>
git commit -m "fix(android): describe change"

# Finish & clean up
git checkout main
git merge --ff-only fix/my-change
git push origin main
git branch -d fix/my-change
```
