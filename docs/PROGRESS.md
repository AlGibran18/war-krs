# Progress

Read this file at the start of every session. Update it at the end of every phase.

- **Current phase:** 5A, queue
- **Status:** built and measured, in review as a pull request from `phase-5a/queue`
- **Last merged PR:** 5, crashes

## Decisions

| Date | Decision |
| --- | --- |
| 27 December 2026 | A full section refuses at once. No waiting list in version 1. |
| 27 December 2026 | PostgreSQL alone decides seats. Redis holds only the queue. |
| 27 December 2026 | The budget is zero. The public demo is a replay on GitHub Pages. |
| 27 December 2026 | Spring Boot 4.2.1, Kotlin 2.4.21, Gradle 9.7.0, Java 25, PostgreSQL 16.16, Redis 8.12.2. |
| 27 December 2026 | Readiness depends on PostgreSQL, not on Redis. Losing the queue must not stop enrollments. |
| 27 December 2026 | The design review before Phase 1 corrected the documents: the rush must reach the credit limit, `created_at` is the decision time, finishing a run waits for requests in progress, the naive schema keeps an index for student lookups, a repeated cancellation succeeds after closing, and the replay export moved to Phase 5B. |
| 27 December 2026 | A rush in Phase 2 has 1,000 students, up to 200 of them at the same time. `TERM_CLOSED` is tested apart from the rush. |
| 27 December 2026 | `BUSY` for a missing database connection moved from Phase 3B to Phase 2. The first measurement of 100 runs had 109 such cases among 479,726 requests, answered as error 500. It was measured again after the change. |
| 28 December 2026 | The CI jobs `check` and `compose` are required for `main`. |
| 28 December 2026 | The permit secret has no default. Docker Compose reads it from `.env`, which is not committed. |
| 28 December 2026 | Lock and statement limits apply only to enrolling and cancelling, not to creating or checking a run. |
| 28 December 2026 | A cancellation stores its decision time, and the checker judges it for BR-06. |
| 28 December 2026 | Stored answers are repeated while the run is active. A finished run answers `TERM_CLOSED`. |
| 28 December 2026 | The measured rush contains no cancellations. Concurrent tests cover them. |
| 28 December 2026 | `BUSY` means that there is no definite answer yet, not that nothing was recorded. A connection that breaks during the commit leaves the result unknown, and the same key resolves it. |
| 28 December 2026 | The crash tests are Kotlin next to the rush, not scripts in `faults/`. They cover the safe engine only. |
| 28 December 2026 | A student who is not in the queue gets `NOT_IN_QUEUE`, and a permit that has just expired no longer counts when joining. |
| 28 December 2026 | Without Redis, the queue answers `BUSY` at once, and runs can still be created and finished. Only the admission waits for Redis. Before this, an application that started without Redis needed 8 seconds for each request to the queue. |
| 28 December 2026 | The queue starts with 200 places and permits of 2 minutes. Both are settings and are reviewed after the load test. |

## Open questions

| Question | Default if the owner does not choose otherwise |
| --- | --- |
| How many sections does a run have? | 50 sections of 40 seats, 5 of them popular |
| Which language does the demo page use? | Indonesian, with a switch to English |

## Known problems

- The prototype runs on Linux only. On Windows, `strategies.py` does not find `schema.sql`, because it splits the path at `/`. Its files are not changed any more, so run it in a Linux container or WSL.
- Resource Saver of Docker Desktop 4.35.1 froze Docker on the owner's laptop whenever it was idle for 5 minutes. It is turned off there. If Docker stops answering, check this setting first.
