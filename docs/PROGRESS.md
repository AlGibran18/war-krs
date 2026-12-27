# Progress

Read this file at the start of every session. Update it at the end of every phase.

- **Current phase:** 1, foundation
- **Status:** built and tested locally, in review as a pull request from `phase-1/foundation`
- **Last merged PR:** none

## Decisions

| Date | Decision |
| --- | --- |
| 27 December 2026 | A full section refuses at once. No waiting list in version 1. |
| 27 December 2026 | PostgreSQL alone decides seats. Redis holds only the queue. |
| 27 December 2026 | The budget is zero. The public demo is a replay on GitHub Pages. |
| 27 December 2026 | Spring Boot 4.2.1, Kotlin 2.4.21, Gradle 9.7.0, Java 25, PostgreSQL 16.16, Redis 8.12.2. |
| 27 December 2026 | Readiness depends on PostgreSQL, not on Redis. Losing the queue must not stop enrollments. |
| 27 December 2026 | The design review before Phase 1 corrected the documents: the rush must reach the credit limit, `created_at` is the decision time, finishing a run waits for requests in progress, the naive schema keeps an index for student lookups, a repeated cancellation succeeds after closing, and the replay export moved to Phase 5B. |

## Open questions

| Question | Default if the owner does not choose otherwise |
| --- | --- |
| How many sections does a run have? | 50 sections of 40 seats, 5 of them popular |
| How long is a permit valid? | 2 minutes |
| Which language does the demo page use? | Indonesian, with a switch to English |

## Known problems

- The prototype runs on Linux only. On Windows, `strategies.py` does not find `schema.sql`, because it splits the path at `/`. Its files are not changed any more, so run it in a Linux container or WSL.
- After Phase 1 is merged, the owner must add the CI jobs `check` and `compose` as required checks for `main`.
