# Logic Labs

Logic Labs is an optional, account-scoped read-only page at `/labs`, available from the existing navigation in both the non-pilot and pilot workspaces. It uses the signed-in workspace's existing records and the canonical `projectDay` projection. Scenario edits stay in component state; Labs has no save path. Planner records, commitments, locked work, active timers, unknown estimates, measured sessions, review events, and paper links remain sourced from existing records. Times use Asia/Colombo.

## Demonstrated features and evidence

The focused emulator browser test is [`tests/browser/labs.spec.ts`](../tests/browser/labs.spec.ts). It seeds synthetic records for Hesara and Nadula in turn, exercises all three modules, follows recovery links into their real destinations, checks clipboard text, and confirms account isolation in both directions. Pilot topic links open the subject topic list because pilot syllabus does not support direct topic query links; Labs names that destination accurately. The focused pure suites are `tests/planning.test.ts`, `tests/backlog.test.ts`, and `tests/recordings.test.ts` (21 tests passed).

| # | Implemented feature | Test evidence |
|---:|---|---|
| 1 | Set a late start and reproject the day | Browser scenario cards; shared projector invariants in `planning.test.ts` |
| 2 | Insert an ephemeral lost-time window | Browser scenario card; fixed-time preservation in `planning.test.ts` |
| 3 | Reduce the focus budget | Browser test sets a lower budget; budget and placement checks in `planning.test.ts` |
| 4 | Change focus and break cadence | Browser scenario card; canonical break projection in `planning.test.ts` |
| 5 | Finish earlier | Browser scenario card; availability interval checks in `planning.test.ts` |
| 6 | Compare two user-set delay scenarios against baseline | Browser test sets A/B delays and checks the B projection loss |
| 7 | Show first and partial lost projections, unknown estimates, and protected commitments | Browser result cards; active/locked/fixed preservation in `planning.test.ts` |
| 8 | Find an unplanned task that fits an actual free interval and remaining budget | Browser assertion with a synthetic open task |
| 9 | Replay recorded sessions chronologically | Browser assertion against the synthetic 09:00 session |
| 10 | Compare current recorded plan with measured time, explicitly labelled as current plan | Browser screenshot and session fixture |
| 11 | Summarize measured time by subject, counting each session once | Browser screenshot and session fixture |
| 12 | Show shortest, longest, and mean focus session lengths | Browser screenshot and session fixture |
| 13 | Show latest revision outcome and its dated history | Browser assertion against the synthetic review |
| 14 | Follow the linked paper, assessment, mistake, and retest records | Browser assertion against the linked synthetic paper chain |
| 15 | Compare measured time and recorded outcomes across two dates | Browser screenshot, including an empty comparison date |
| 16 | Copy a factual private debrief only after the user's button press | Browser presses copy and reads back factual private debrief text; no external sharing |
| 17 | List missed-class recording recovery with an existing subject-workflow link | Browser follows Hesara topic catch-up and Nadula Planner backlog, verifying synthetic missed lesson/recording |
| 18 | List overdue revisions with their recorded due dates | Browser screenshot and due review fixture; backlog derivation in `backlog.test.ts` |
| 19 | Show topic scope for the earliest recorded future exam | Browser assertion against the synthetic exam |
| 20 | Rank up to three concrete actions from existing backlog evidence | Browser screenshot and synthetic backlog records; backlog ordering in `backlog.test.ts` |

These are 20 working features. The feature count excludes potential future work and labels without a separate behavior.

## Screenshots

- Hesara desktop: [logic-labs-desktop.png](rhythm-labs/screenshots/logic-labs-desktop.png)
- Hesara mobile, 390 px viewport: [logic-labs-mobile.png](rhythm-labs/screenshots/logic-labs-mobile.png)
- Nadula pilot desktop: [logic-labs-nadula-desktop.png](rhythm-labs/screenshots/logic-labs-nadula-desktop.png)
- Nadula pilot mobile, 390 px viewport: [logic-labs-nadula-mobile.png](rhythm-labs/screenshots/logic-labs-nadula-mobile.png)

All screenshots use synthetic records in the local `demo-studyforge` emulator. They do not contain live account data.

## Local demo

From this branch, run `npm ci`, then `npm run dev:emulator`. The approved launcher starts only local Auth and Firestore emulators under the `demo-studyforge` project and creates synthetic `nadula` and `hesara` accounts. Open `http://127.0.0.1:5180`; sign in as `hesara` with password `emulator-fixture` and select **Logic Labs**, or sign in as `nadula` with the same password and select **Labs** in pilot navigation. A fresh launcher has empty records, so the page presents its empty state until records are added through the app.

To run the grouped seeded demo and regenerate the screenshots, use the existing browser harness:

```sh
FIREBASE_EMULATORS_PATH=/tmp/studyforge-firebase-emulators \
XDG_CONFIG_HOME=/tmp/studyforge-xdg-config \
FIREBASE_CLI_DISABLE_UPDATE_CHECK=1 \
STUDYFORGE_CHROMIUM=/usr/bin/chromium \
INK_TEST_PATTERN='Labs demonstrates' npm run test:e2e
```

The fixture is cleared and seeded in the local emulator. It never connects to production or modifies application records outside the emulator.
