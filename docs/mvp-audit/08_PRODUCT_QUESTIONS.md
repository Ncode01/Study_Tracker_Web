# Product questions

## What should happen to a flexible weekly obligation when another occurrence becomes due?

A required recording can age out of Today's recent window. Keeping every unstarted week could create a backlog, but silently treating an older week as satisfied risks losing compulsory work. Alternatives are indefinite carry-over with an explicit skip, or prompting for a disposition when the next occurrence arrives. Recommend preserving each open occurrence and offering “Skip this week” with a reason optional. Completed, skipped and superseded should remain distinguishable.

## How should a genuinely overlapping actual session be reconciled?

Stable IDs protect operation retries, while different IDs from different devices can still overlap. Alternatives are to reject the second write, always choose one device, or save both as a conflict and ask which intervals to keep. Recommend showing both records in a small reconciliation flow and excluding overlapping minutes from double credit while awaiting resolution. The user should retain the option to correct mistaken timestamps.

## What counts as a ready-to-study prerequisite for recommendation purposes?

The existing ranker treats Practicing and Confident as ready, even though these may represent different readiness for an upcoming lesson. Alternatives are Practicing-or-Confident, Confident only, or per-relationship readiness thresholds. Recommend Practicing-or-Confident for ordinary dependencies and an explicit stronger readiness requirement only on relationships where the material warrants it. This choice affects which work appears first and how large the recovery queue feels.
