# Roadmap

One phase has one goal and fits in one PR. A phase starts only after the owner approves its plan, and it is done only when every condition is proven. There are no dates.

| Phase | Result |
| --- | --- |
| 1 | The project builds and CI is green |
| 2 | The naive engine visibly breaks |
| 3A | The safe engine takes seats correctly |
| 3B | Repeated and cancelled requests are safe, 100 clean runs |
| 4 | Crashes of the application and PostgreSQL lose nothing |
| 5A | The queue works, and losing Redis does not affect seats |
| 5B | One command produces the load report for 10,000 students |
| 6A | The public replay is online |
| 6B | Audit and documentation |
| 7A | A clock that is set back does no harm, and every guard has a test |
| 7B | Every published number says exactly what it counts, then the release |
| 8A | The second version of the public page is specified, and its prototype is approved |
| 8B | The new look and both pages are online, with all existing content |
| 8C | The replay can be controlled step by step |
| 8D | Both pages have the new design with two lecture halls, and the replay is on the deep dive |
| 8E | The page is checked, and version 1.1.0 is released. The one-minute test with a person is still open |
| 9A | The first screen says which engine is which, and version 1.1.1 is released |
| 9B | The naive engine with a unique index is measured, and version 1.2.0 is released |
| 9C | The causes of `BUSY` are counted and measured, and version 1.2.1 is released |
| 9D | The way to PostgreSQL and the size of the connection pool are measured, and version 1.3.0 is released |

Version 1.0.0 was released after Phase 7B. Version 1.1.0 was released at the end of Phase 8E, version 1.1.1 after Phase 9A, version 1.2.0 after Phase 9B, version 1.2.1 after Phase 9C, and version 1.3.0 after Phase 9D. The [changelog](../CHANGELOG.md) shows what each phase added.

## Phase 1: foundation

- **Goal:** anyone can clone the project and run the tests with one command.
- **Build:** Gradle wrapper, Spring Boot application with a health endpoint, Docker Compose with PostgreSQL and Redis, one Testcontainers test for each, formatter, and GitHub Actions.
- **Not included:** business tables and enrollment code.
- **Done when:**
  - `./gradlew check` passes from a clean clone and in CI.
  - `docker compose up --wait` starts a healthy application.
  - Versions are pinned, and CI actions are pinned to a commit.
  - Ports are published on `127.0.0.1` only.
- **The owner can explain:** why tests use a real database instead of an in-memory one.

## Phase 2: naive engine and checker

- **Goal:** show the problem with numbers.
- **Build:** `naive` and `control` schemas, seed data, run API, section list (F-01), `NaiveEngine`, `BUSY` when no database connection is free, checker, and a test that sends a concurrent rush.
- **Not included:** permits. The student ID comes from a test-only header until Phase 3A.
- **Done when:**
  - The same seed creates the same sections and the same requests.
  - The naive engine exceeds the capacity in at least 90 of 100 runs. The report is saved.
  - Each checker query is tested with data that violates its rule and with clean data.
  - The naive engine contains no artificial delay, and its student lookups use an index.
  - Every rush makes `SECTION_FULL`, `COURSE_ALREADY_TAKEN`, `CREDIT_LIMIT_EXCEEDED`, and `SCHEDULE_CONFLICT` refuse some requests. `TERM_CLOSED` has its own test, because the term stays open during a rush.
  - Finishing a run waits for the requests in progress before the checker starts.
- **The owner can explain:** which two steps of two students must overlap to oversell a seat.

## Phase 3A: safe engine

- **Goal:** seats and student rules stay correct at the same time.
- **Build:** `safe` schema, `SafeEngine` for enrolling, and permit signing and checking. Tests create permits directly.
- **Not included:** idempotency, cancellation, and the Redis queue.
- **Done when:**
  - The tests of BR-01 to BR-07 pass.
  - Removing the student lock makes the BR-04 and BR-05 tests fail. Removing the seat condition makes the BR-01 test fail. Both are shown in the PR, then restored.
  - A request that is checked before closing and commits after it is not reported as a violation.
  - The student header from Phase 2 is gone from the main code.
- **The owner can explain:** why locking the section alone does not protect credits and schedules.

## Phase 3B: repeats and cancellation

- **Goal:** a repeated click or a lost response never changes the result.
- **Build:** idempotency keys, cancellation, and `BUSY` for lock and statement time limits.
- **Done when:**
  - The tests of BR-08 to BR-10 pass.
  - The safe engine has 0 violations in 100 runs with the same rush as the naive engine. The naive engine is measured again on the same commit, because both engines now need permits. The report is saved.
  - A lock timeout gives `BUSY`, and repeating with the same key works.
- **The owner can explain:** why the answer is stored in the same transaction as the enrollment.

## Phase 4: crashes

- **Goal:** prove that "accepted" is a promise.
- **Build:** one command that kills the application and PostgreSQL during a rush, restarts them, and compares the client's log with the table.
- **Not included:** Redis, which arrives in Phase 5A.
- **Done when:**
  - 20 kills of each component lose no accepted enrollment and cause no violation.
  - Repeating every request after the restart causes no violation.
  - A test covers a lost response after a successful commit.
  - The README says which failures were not tested, such as power loss.
- **The owner can explain:** what happens when the commit succeeds but the response does not arrive.

## Phase 5A: queue

- **Goal:** let students in at a controlled speed.
- **Build:** Lua scripts, admission, status, leaving, expiry, and a report with 20 kills of Redis.
- **Done when:**
  - Concurrent joins keep one position per student, and the order follows the arrival numbers.
  - Two application instances never admit more than the limit.
  - Killing Redis during a rush causes no violation, and valid permits still work.
  - A student who disappears loses the place after the permit expires.
- **The owner can explain:** why the permit is signed instead of being looked up in Redis.

## Phase 5B: load and monitoring

- **Goal:** measure 10,000 students honestly.
- **Build:** k6 scenario, metrics, Prometheus, Grafana dashboard, the export of the replay data, and one command that runs both engines and writes the report.
- **Done when:**
  - One command produces the complete report described in the design.
  - Each engine has at least 3 full runs, and the report shows every run, not only the best one.
  - The README states whether each target was reached.
  - The replay data of every run is saved before the next run empties the tables.
  - Any tuning shows the figures before and after.
- **The owner can explain:** the difference between queue time and enrollment latency, and why p95 is reported instead of the average.

## Phase 6A: public replay

- **Goal:** a visitor understands the project within one minute.
- **Build:** static page with both engines side by side, and deployment to GitHub Pages.
- **Before building:** show the owner two different visual designs and wait for a choice.
- **Done when:**
  - The page plays recorded data from Phase 5B and links to the reports.
  - It says that the students are simulated and that this is a recording.
  - It works on a phone, with a keyboard, and with reduced motion. Screenshots are checked.
  - The live address is checked after the deployment.
  - One person outside the project can explain the idea after one minute.
- **The owner can explain:** the whole project in 30 seconds.

## Phase 6B: audit and version 1.0.0

- **Goal:** a repository that survives a critical reader.
- **Build:** a full check from a clean clone, dependency and secret scan, final README with a GIF, `README.id.md`, changelog, release notes, and portfolio texts.
- **Done when:**
  - Every number in the README matches a saved report.
  - A new clone works by following only the README.
  - The README lists the weaknesses.
  - The CV summary, LinkedIn post, interview answers, and claims to avoid are ready. They stay outside the repository.
  - The repository description, topics, and demo address are set.
- **The owner can explain:** the biggest weakness and what would come next.

## Phase 7A: clock and missing tests

A second review after Phase 6B found problems that must be solved before the release.

- **Goal:** a clock that is set back for a moment causes no wrong refusal and no wrong violation, and every guard has a test.
- **Build:** opening and closing of a run that allow for the clock, tests for the guards that none covered, leaving the queue as one script, and a steady clock for the queue time in the load test.
- **Not included:** changes of the naive engine, the targets, or the rules of the checker. A clock that goes back exactly at a scheduled opening or closing stays a known weakness.
- **Done when:**
  - The clock tests fail with the old code.
  - Every guard is broken once, and a test fails each time.
  - An enrollment after the scheduled closing is still found.
  - All tests pass 5 times in a row.
- **The owner can explain:** why a time from the clock is not enough to say what happened first.

## Phase 7B: honest numbers

- **Goal:** every number in the README and on the page says exactly what it counts.
- **Build:** different students per section in the reports, rushes without repeated clicks, new measurements on a computer with a correct clock, new texts and recording, and README tests that connect each number with its sentence.
- **Not included:** changes of the naive engine, the targets, or the rules of the checker, and new crash tests.
- **Done when:**
  - Enrollments are never called students.
  - The README says what the naive engine lacks and where it is faster.
  - Every changed number in the README makes a test fail, also in the text of the picture.
- **The owner can explain:** the difference between an enrollment and a student in the results.

## Phase 8: professional engineering showcase

A visitor understands the problem within one minute, and a technical reader can follow every claim to the data, a diagram, or the source code. The [specification](SHOWCASE.md) describes the pages, the components, and the source of every number.

These rules hold for all parts, 8A to 8E:

- The backend, the business rules, the database, the transactions, the recordings, and the reports do not change.
- The page stays plain HTML, CSS, and JavaScript on GitHub Pages, without packages.
- Every number comes from a saved report. The tests read the reports again and compare.
- Existing addresses and anchors keep working, and both languages have the same content.
- The page that is online is complete after every merge. Nothing on it is announced as "coming soon".
- All existing tests pass. A test is changed only when the specification changes what it checks, and the PR says so.

## Phase 8A: definition and design

- **Goal:** the owner can judge the result before it is built.
- **Build:** this definition, the specification, the design system, a prototype of both pages in both languages that reads the saved reports and the source code, and a tested way back to the old page.
- **Not included:** any change of the page, the replay, or the tests.
- **Done when:**
  - The prototype is checked at 1440 and 390 pixels and does not scroll sideways from 320 to 1440 pixels.
  - Every step of all 6 runs in the prototype equals the recording.
  - The roadmap, the progress, and the specification agree.
  - The owner has approved the prototype.
- **The owner can explain:** why the design starts with what the data can show.

## Phase 8B: foundation

- **Goal:** the new look and the two pages carry everything that is online today.
- **Build:** the design system, the build of two pages per language, the navigation with the contents bar, the wheel in the opening with the choice of a class, the seat grid in the existing replay, the new preview picture for shared links, and the move of the existing content.
- **Not included:** new controls of the replay, the new laboratory, and the new explorer. The slider race and the five steps of version 1.0.0 move to the deep dive in the new look, so nothing is missing in between.
- **Before merging:** the one-minute test with the page of version 1.0.0. The owner reported on 29 December 2026 that it was done, and decided to go on without writing down the answer. The test in Phase 8E still needs a written answer.
- **Done when:**
  - `/`, `/en/`, and the anchors `#sebab`, `#bukti`, and `#rebutan` lead to the right content, checked on the live page.
  - Every sentence and number of the old page is on one of the new pages, or the PR names it and says why it is gone.
  - All colors come from the tokens of the specification. A test calculates their contrast, and another one proves that red marks only violations and that the gray of the naive engine is never text.
  - The whole wheel is visible on the first screen at 390 by 844 pixels, and no label touches a seat or a mark from 320 pixels on.
  - A test proves that both rings use the same classes, scale, and capacity, and that the wheel, the grid, and the line chart show the same step.
  - The replay shows only recorded steps, and a test compares them with the recording.
  - The contents bar names the current part, works with the keyboard, and never covers a title or the focus.
- **The owner can explain:** why the page is generated from the reports instead of written by hand.

## Phase 8C: experiment replay

- **Goal:** a visitor can find and inspect the moment when a class becomes too full.
- **Build:** steps back and forward, jump to the next enrollment over the capacity, details of a class, three speeds, the line without repeated courses, and links to a moment.
- **Not included:** single students, refusals, or response times over time. The recording does not contain them.
- **Done when:**
  - A test compares every step of both engines in all 6 runs with the recording, and no value between two steps is ever shown.
  - A label always names the shown moment, and the final result of the run stands next to each count.
  - A test runs all controls with the keyboard alone, another one with the mouse, and a third one with touch.
  - The letters do nothing while the focus is outside the replay.
  - A link opens the same run, step, and class. Wrong values in a link do no harm.
- **The owner can explain:** what a recording with one total every 0.25 seconds can prove, and what it cannot.

## Phase 8D: new design

The owner changed the rest of Phase 8 on 29 December 2026. The old Phases 8D, 8E, and 8F are in the [ideas](IDEAS.md#former-phases-8d-to-8f).

- **Goal:** both pages look like the design of the owner, without losing evidence or an old link.
- **Build:** two lecture halls with the 100 rushes on the overview, the order and the colors of the design on both pages, the replay of Phase 8C on the deep dive, and the logo.
- **Not included:** the backend, the reports, new measurements, the pictures in both README files, and the release.
- **Done when:**
  - The halls end at 96 and 0. A test compares every rush with the report, and another one proves that joining changes no count.
  - The page says which part of the halls is an illustration.
  - The replay has all controls and tests of Phase 8C at its new address, and links from Phase 8C still open their moment.
  - All colors are in the specification, and a test checks the contrast of the dark and of the light parts with the limits of Phase 8B.
  - Both languages have the same content, all old anchors work, and each page is at most 60 KB when compressed.
  - Everything works with the keyboard, with less motion, without JavaScript, and from 320 pixels on. The halls draw nothing while nobody sees them.
  - The owner has compared pictures of both pages with the design at 390 and 1280 pixels.
- **The owner can explain:** which part of the lecture halls is measured, and which part is an illustration.

## Phase 8E: closing and release

- **Goal:** the page survives a critical reader, and version 1.1.0 is released.
- **Build:** new pictures in both README files, an accessibility check, the final comprehension test, and the release.
- **Not included:** new measurements and new parts of the page.
- **Done when:**
  - Every number of the table in the specification has a test that fails when the number changes.
  - An automatic accessibility check finds no serious problem.
  - The one-minute test was done with the new page and at least one person who had not seen the project, the answer is written down, and it passed. Without a real answer, this phase is not done. **Not fulfilled:** version 1.1.0 was released on 1 January 2027, but the recorded answer was written by an AI and does not count. The test with a person has not been done yet.
  - The live pages are checked in both languages.
  - Version 1.1.0 is published after the owner has allowed it.
- **The owner can explain:** the whole project in 30 seconds with the new page open.

## Phase 9A: clear first screen

- **Goal:** the first impression is clear, and no claim stands without evidence.
- **Build:** the names of the engines inside the lecture halls, hidden counts while a visitor joins, a text for the worst rush, one form of address in Indonesian, and no claims about tutorials.
- **Not included:** a third engine, changes of the rules or the engines, new measurements, and a new design.
- **Done when:**
  - A browser test finds both names complete and readable on the first screen at 1366 by 633 and 1536 by 730 pixels, and not cut at 320, 360, and 390 pixels.
  - A test proves that the counts are hidden while a visitor joins and come back afterwards.
  - Version 1.1.1 is published after the owner has allowed it.
- **The owner can explain:** why a correct number in the wrong place can mislead a reader.

## Phase 9B: naive engine with a unique index

- **Goal:** measure which mistakes of the naive engine a unique index stops, and which ones it does not.
- **Build:** a third engine with the code of the naive one and one unique index, a new migration, its tests, a measurement of 100 rushes with and 100 without double clicks for three engines, and the result in both README files and on the deep dive.
- **Not included:** the third engine on the overview, load tests and crash tests of it, conclusions about speed, and changes of the rules or of the other engines.
- **Expected before measuring:** BR-03 is never broken. BR-01, BR-04, and BR-05 still are, and BR-04 less often.
- **Done when:**
  - The schemas of both naive engines differ only in the unique index, and a database of version 1.1.1 can be upgraded. Tests prove both.
  - Only this index leads to `COURSE_ALREADY_TAKEN`. Other database errors stay errors.
  - The report is saved, and its numbers in the README files and on the page are compared by tests.
  - Version 1.2.0 is published after the owner has allowed it.
- **The owner can explain:** why a unique index is not enough.

## Phase 9C: causes of `BUSY`

- **Goal:** replace "the cause is not known" in the README files with a measured answer.
- **Build:** a count of every `BUSY` by its cause, tests that cause each of them on purpose, trials with a fresh and a warm system, and the measurement of Phase 9B once more with the causes.
- **Not included:** higher limits, changes of the rules, the engines, or the page, repeated requests inside the rush, and an engine with `SERIALIZABLE`.
- **Done when:**
  - Every `BUSY` is counted with one cause, and a test fails when a cause is wrong or missing.
  - After every failure of the database, the safe engine answers the same key and saves the enrollment once.
  - The reports are saved, and the numbers in the README files are compared by tests.
  - The report separates what is proven from what is likely.
  - Version 1.2.1 is published after the owner has allowed it.
- **The owner can explain:** when the safe engine gives no answer, and what happens to the student.

## Phase 9D: connection pool

- **Goal:** find out why the database connections are in use for so long, and whether more of them help.
- **Build:** timers for the wait and the transaction of each engine, a measurement with 20, 40, and 80 connections, with the application in the process of the students, in a process of its own, and in Docker, and panels for the causes of `BUSY` and the timers.
- **Changed during the phase:** the third place. Trials showed that the way from Windows into Docker takes most of the time, and the first two places both use it.
- **Not included:** changes of the rules, the order of a transaction, or the page, a higher limit than 2 seconds, a second computer, and an engine with `SERIALIZABLE`.
- **Done when:**
  - The rule for a larger pool is written down before the measurement.
  - The report shows all sizes and places, also when they do not fit the expectation.
  - The safe engine breaks no rule with any size.
  - A test fails when a timer or a panel is wrong.
  - Version 1.3.0 is published after the owner has allowed it.
- **The owner can explain:** why more connections are not always the answer.
