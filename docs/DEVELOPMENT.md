# Development and candidate review

## Local requirements

Use Node.js 22.12 or newer. Browser and Firestore rules tests require Java 21 and may download Firebase emulators on first use. The web app uses Firebase Spark; browser tests provision disposable `demo-studyforge` emulator fixtures. Do not use real learner records for candidate testing.

## Review an approved integration candidate

Use an isolated detached worktree so the current checkout is left alone. In Windows PowerShell, replace the SHA only with an explicitly approved candidate:

```powershell
git fetch origin integration/academic-journey
$candidate = '7069f2f42b46528f46e6eeb160cba457572e65ee'
git worktree add --detach ..\Trululu-Journey-Review $candidate
Set-Location ..\Trululu-Journey-Review
node --version
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

For the two focused demo-emulator browser scenarios used during this candidate review:

```powershell
$env:INK_TEST_PATTERN = 'Academic Journey opens from Studies|offline timer keeps a frozen finish'
# Optional: pause Playwright for interactive debugging.
# $env:PWDEBUG = '1'
npm.cmd run test:e2e
Remove-Item Env:INK_TEST_PATTERN
Remove-Item Env:PWDEBUG -ErrorAction SilentlyContinue
```

The repository script starts only Auth and Firestore emulators with project ID `demo-studyforge`; its runner creates disposable fixtures for both configured demo usernames. Java 21 is needed. A passing Playwright summary does not by itself mean the outer Firebase CLI completed cleanly: record both test results and the final command exit status. Run the full rules suite only when it is part of the requested review; see [implementation verification notes](IMPLEMENTATION.md).

For candidate `7069f2f42b46528f46e6eeb160cba457572e65ee`, the recorded core checks passed: typecheck, lint, 117 unit tests, and build. The two focused scenarios named above passed, while the overall Firebase CLI command exited 2 during teardown. This candidate evidence is not a full browser-suite pass; see [the execution ledger](EXECUTION_LEDGER.md) for the command and details.

## Development workflow

For ordinary local development, follow [README local setup](../README.md#local-development) and [Firebase setup](FIREBASE_SETUP.md). Use `.env.local` only for a deliberately configured local app. Do not use `npm run dev` with production `.env` values to review an integration candidate, and do not sign in to production for testing. Never copy credentials, private configuration, or learner data into a review branch or commit.

Before proposing a code change, inspect the current branch and working tree, read the applicable `AGENTS.md`, and keep the change within its agreed scope. Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; use emulator-backed browser or rules tests when relevant. Report actual commands, results, warnings, and any unverified behavior. Keep a focused diff, use a conventional commit, push only the authorized feature branch, and verify its remote commit. Do not merge, deploy, or change live data without explicit authorization.

## Release boundary

Local candidate review is not release approval. Consult [deployment prerequisites and guarded deployment command](DEPLOYMENT.md) and the [execution ledger](EXECUTION_LEDGER.md) for current status. Deployment requires an explicitly authorized target, confirmed Firebase project and Spark plan, valid owner-only configuration, reviewed rules and indexes, required checks, and appropriate account/deep-link verification. Never infer deployment authorization from a successful local build or from a live-app link in the README.
