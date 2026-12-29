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
| 8D | Visitors move the time of a request and see the race condition appear and disappear |
| 8E | Visitors follow one enrollment through the system, down to the source code |
| 8F | The evidence is complete, and new readers understand the page |

Version 1.0.0 was released after Phase 7B. Version 1.1.0 is proposed after Phase 8F. The [changelog](../CHANGELOG.md) shows what each phase added.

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

These rules hold for all parts, 8A to 8F:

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
- **Before merging:** the one-minute test with the page of version 1.0.0. The owner reported on 29 December 2026 that it was done, and decided to go on without writing down the answer. The test in Phase 8F still needs a written answer.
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

## Phase 8D: race condition laboratory

- **Goal:** a visitor causes a race condition and sees why the safe engine prevents it.
- **Build:** the slider for the time of Budi, four known moments, both engines side by side, the strip with all results, the events in order, the SQL that decides, the full SQL, the short example on the overview, and the advanced mode with three scenarios.
- **Not included:** other isolation levels and deadlocks.
- **Done when:**
  - A test checks every position of the slider against rules that are written down separately. The naive engine gives both results, and the safe engine always gives 40 of 40.
  - A test tries every possible order of the advanced mode. The safe engine never breaks a rule, no request waits forever, and the naive engine breaks the rule in some orders and keeps it in others.
  - The SQL is read from the Kotlin code, and a test compares the order of the statements with the engines.
  - Every wait has a visible label, also at 320 pixels.
  - The laboratory is marked as an illustration in both languages.
- **The owner can explain:** the order of steps that oversells the last seat, without looking at the page.

## Phase 8E: architecture and decisions

- **Goal:** a technical reader gets from a claim to the line of code within two clicks.
- **Build:** the architecture explorer with four components and five stages, the transaction with its code, and the decisions with their price.
- **Not included:** a syntax highlighter from a package, and changes of the Kotlin code to make it look better.
- **Done when:**
  - Every stage shows its components, its path, its decision, and what happens when each component fails, with the report that tested it.
  - The limits in the texts are read from `application.yaml`, and the code from the repository. A test proves that a missing piece stops the build.
  - Every link to code opens the right line of the published commit.
  - Every decision has a reason, a price, code, and a report.
  - The explorer works with the keyboard and at 390 pixels.
- **The owner can explain:** the price of each decision, and what happens when Redis or PostgreSQL stops.

## Phase 8F: evidence and audit

- **Goal:** the page survives a critical reader.
- **Build:** the performance and reliability parts, an accessibility check, new pictures in both README files, and the final comprehension test.
- **Not included:** new measurements.
- **Done when:**
  - Every number of the table in the specification has a test that fails when the number changes.
  - Text reaches the contrast of WCAG 2.2 AA, everything works with the keyboard, and an automatic check finds no serious problem.
  - Nothing scrolls sideways from 320 to 1440 pixels, and each page is at most 60 KB when compressed, without the font.
  - The one-minute test was done with the new page and at least one person who had not seen the project, the answer is written down, and it passed. Without a real answer, this phase is not done.
  - The live pages are checked in both languages.
- **The owner can explain:** the whole project in 30 seconds with the new page open.
