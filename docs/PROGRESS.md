# Progress

Read this file at the start of every session. Update it at the end of every phase.

- **Current phase:** 9D, connection pool, for version 1.3.0. Built and measured on the local branch `phase-9d/connection-pool`, not pushed yet
- **Status:** [version 1.2.1](https://github.com/AlGibran18/war-krs/releases/tag/v1.2.1) was released on 2 January 2027 from `e0f389f`, the merge commit of PR 24. The page online is the one of this commit.
- **Next:** the owner decides about the size of the pool and allows the push. The pull request, the merge, and the release of version 1.3.0 need their own permission. The one-minute test with a person is still open
- **Before a measurement:** check the clock of Docker. It was wrong by 6.84% on 1 January 2027. Restarting WSL and Docker and stopping `systemd-timesyncd` in the Ubuntu of WSL brought it below 0.03%. On 2 January 2027 it was wrong by 1.44%, and stopping `systemd-timesyncd` was enough, after about two minutes. Plug in the laptop
- **One-minute test:** not done yet with a person for the new page. The answer of 1 January 2027 was written by an AI and does not count. The steps are in the [specification](SHOWCASE.md#one-minute-comprehension-test).
- **Last merged PR with code:** 24, causes of `BUSY`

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
| 28 December 2026 | A student in the load test thinks for 500 ms between two attempts, so that the queue fills. |
| 28 December 2026 | The web server accepts 20,000 connections instead of 8,192. The reports show both. The 200 places of the queue, the 200 threads, and the limits of the database stay, because every target was reached. Virtual threads were slower in a trial. |
| 28 December 2026 | CI runs the load test with 500 students, only to prove that the command works on another computer. |
| 28 December 2026 | The owner chose the third design of the replay page: a round lecture hall with one dot per seat. It also shows the crash tests, the problem that the load test found, and the limits. |
| 28 December 2026 | The replay page also lets visitors try the race for the last seat, shows the way of one enrollment, and names the author with three design decisions. |
| 28 December 2026 | The page is Indonesian, with an English version at its own address, so that shared links have the right preview. |
| 28 December 2026 | Every engine keeps its color on the page. Red marks every violation of a rule, also courses saved twice, and nothing else. Every engine also has a text label. |
| 28 December 2026 | The page names the highest p95 of the safe engine from all 6 runs, the 3 of the load test and the 3 repeated ones, not only the faster ones. |
| 28 December 2026 | The font Archivo is in the repository under its open license, so the page loads nothing from other sites. |
| 28 December 2026 | Only version 1.0.0 is released. The versions 0.1.0 to 0.5.0 of the first roadmap were never created, and the changelog lists the phases instead. |
| 28 December 2026 | The README judges the targets by all 6 runs of the safe engine, as the page does. |
| 28 December 2026 | A second review found that the published pages call enrollments students, that a clock that is set back can break a run, and that five guards had no test. The release waits for Phases 7A and 7B. |
| 28 December 2026 | A run opens its term one minute before it is created, and closes it after the last decision. The scheduled closing never moves to a later time. |
| 29 December 2026 | One report with 6 runs per engine replaces the two reports with 3 runs each on the page and in the README. The older reports stay saved. |
| 29 December 2026 | The smaller rushes are measured with and without double clicks. The page shows the ones without, because only they show too many different students. |
| 29 December 2026 | A measurement stops when the clock of Docker is wrong by more than 1%. The crash tests do not check it, because they compare no durations. |
| 29 December 2026 | Phase 8 improves the public page only. Several application instances stay an idea for later. |
| 29 December 2026 | A wheel with one ring per engine opens the page, and a grid of 2,000 seats shows the details in the replay. The owner chose this third mockup over the second one, which had only the grid. Both replace the round lecture hall of Phase 6A. |
| 29 December 2026 | The palette Forest Green Editorial replaces the colors of all mockups. Navy is only for code and technical paths. |
| 29 December 2026 | The architecture explorer keeps the five stages of version 1.0.0 and shows four components instead of the seven of the third mockup. Seven parts without an order explained the structure, but not what happens to an enrollment. |
| 29 December 2026 | The race condition laboratory keeps the slider of version 1.0.0, and its result follows from the order of events. The model with single steps stays as the advanced mode. |
| 29 December 2026 | The laboratory stands on the deep dive. The overview keeps one short example at the old anchor `#sebab`. |
| 29 December 2026 | The contents of the deep dive stay at the top of the screen, because that page is about 13,000 pixels long on a phone. |
| 29 December 2026 | Before Phase 8B, the page online was saved as a tag, and the [way back](ROLLBACK.md) was rehearsed without a deployment. |
| 29 December 2026 | Only the replay has playback controls. The page opens still, on the final result, so that the wheel agrees with the headline. |
| 29 December 2026 | The page is split into an overview and a deep dive, because one page had grown to 13 screens on a phone. |
| 29 December 2026 | The new replay shows only recorded steps of 0.25 seconds. The smooth movement between them was invented by the page. |
| 29 December 2026 | The feature is called "Experiment replay", not "Experiment controller", because visitors cannot run an experiment. |
| 29 December 2026 | The headline names the naive engine, and the replay always says whether a number is a snapshot or the final result. |
| 29 December 2026 | The SQL on the page is read from the Kotlin code. Version 1.0.0 showed statements that were shortened by hand. |
| 29 December 2026 | The contents bar has six parts in Phase 8B. The parts about one transaction and about the method follow in Phases 8E and 8F with their content. |
| 29 December 2026 | The owner did the one-minute test with the page of version 1.0.0 and goes on without a written answer. It is not counted as passed, and the test in Phase 8F stays a condition. |
| 29 December 2026 | The third speed of the replay is 2×, because the eye can still follow it. Links to a moment end with `#replay`, so that they open at the replay. |
| 29 December 2026 | Phase 8 ends with two phases: 8D, the new design of the owner, and 8E, closing and release. The former Phases 8D to 8F are ideas for later, except for the one-minute test, the pictures of the README, and the accessibility check, which are part of 8E. |
| 29 December 2026 | Two lecture halls with the 100 smaller rushes replace the wheel, because only these rushes show different students without a seat. The dark blue palette of the owner replaces Forest Green Editorial. |
| 29 December 2026 | The first page plays by itself again, and has a pause button. The replay with 10,000 students stands on the deep dive and still waits for the visitor. |
| 29 December 2026 | Orange is only for violations. The logo is the one exception. |
| 29 December 2026 | The page has a button to the LinkedIn profile of the owner. Before, the owner wanted no such link. |
| 1 January 2027 | On a phone, the order of the controls differs from the design of the owner, so that every button brings its result onto the screen. |
| 1 January 2027 | The documents and the page no longer say that the naive engine is the pattern of many tutorials. They describe what it does, which the code proves. |
| 1 January 2027 | After version 1.1.0, two small phases follow: 9A corrects the first screen for version 1.1.1, and 9B measures the naive engine with a unique index for version 1.2.0. |
| 1 January 2027 | The answer of the one-minute test stays as it is. The owner confirmed that it comes from a friend. |
| 2 January 2027 | The third engine shares the code of the naive one, so that only the unique index differs. It stands in the README files and on the deep dive, not on the overview. |
| 2 January 2027 | The new report does not replace the one of Phase 7B. The lecture halls and the older tables keep their numbers. |
| 2 January 2027 | This corrects the decision of 1 January 2027 about the one-minute test. The answer does not come from a friend. An AI (Claude) wrote it, after it had read the page, the code, and the condition for passing. The earlier confirmation of the owner was wrong. The answer is not counted, and the test with a person is still open. |
| 2 January 2027 | Every `BUSY` in the measurement comes from the 2 seconds for a database connection. The limit and the 20 connections stay, because a higher limit would only hide the wait. |
| 2 January 2027 | The new measurement does not replace the numbers of Phase 9B. It ran the same rushes, but one more connection watched PostgreSQL. |
| 2 January 2027 | Before the measurement of Phase 9D: a larger pool is proposed only when the rushes of the safe engine are at least 10% faster for 7 of 8 seeds, in both places on Windows, without a violation. |
| 2 January 2027 | 80 connections fulfil this rule. The proposal is still to keep 20, because in Docker, where Docker Compose runs the application, 80 were not clearly faster. The owner has not decided yet. |

## Open questions

| Question | Default if the owner does not choose otherwise |
| --- | --- |
| How many sections does a run have? | 50 sections of 40 seats, 5 of them popular |

## Known problems

- On a laptop, the pause button and the counts of the lecture halls are below the first screen. The names of the engines are on it since Phase 9A.
- On 29 December 2026, the browser tests waited forever once. On 1 January 2027, the same happened to a script with the same helper: Chrome had taken the command to close, but never ended. The helper now ends this Chrome after 5 seconds. It is likely, but not proven, that this was also the first cause.
- The new pages were tested in Chrome only, not in Firefox or Safari, on a real phone, or with a screen reader.
- The prototype runs on Linux only. On Windows, `strategies.py` does not find `schema.sql`, because it splits the path at `/`. Its files are not changed any more, so run it in a Linux container or WSL.
- Resource Saver of Docker Desktop 4.35.1 froze Docker on the owner's laptop whenever it was idle for 5 minutes. It is turned off there. If Docker stops answering, check this setting first.
- The clock of Docker on the owner's laptop ran about 5% too fast on 28 December 2026 and was set back several times per minute. Durations that k6 measures inside Docker were then about 5% too long. The cause: `systemd-timesyncd` in the Ubuntu WSL followed the internet, while WSL followed Windows, whose clock was 0.56 seconds ahead. Both changed the same clock, and restarting WSL did not help. `wsl -d Ubuntu -u root systemctl stop systemd-timesyncd` before a measurement solves it until WSL starts again. The reports of Phase 7B were measured that way. For the older reports it is unknown.
