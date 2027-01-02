# Changelog

Version 1.0.0 is the first release. The phases before it were merged one by one, and each has a pull request with its evidence.

## [1.3.0](https://github.com/AlGibran18/war-krs/releases/tag/v1.3.0), 2 January 2027

The rules, the engines, the settings, and the page are unchanged.

### Phase 9D: connection pool ([#26](https://github.com/AlGibran18/war-krs/pull/26))

- The application times the wait for a connection and the transaction of each engine. The Grafana dashboard shows both, and the causes of `BUSY`.
- 216 rushes compare 20, 40, and 80 connections, with the application in three places. On Windows, the way into Docker takes most of the time of a transaction. Next to PostgreSQL, the rushes of the safe engine were 46% faster with the same 20 connections.
- More connections made the rushes on Windows faster, but not clearly in Docker. The setting stays at 20.
- This corrects version 1.2.1, which took the shared laptop for the likely reason of the long waits.

## [1.2.1](https://github.com/AlGibran18/war-krs/releases/tag/v1.2.1), 2 January 2027

The rules, the engines, and the page are unchanged.

### Correction ([#23](https://github.com/AlGibran18/war-krs/pull/23))

- Correction: the one-minute test with a person has not been done yet. The answer recorded for version 1.1.0 was written by an AI that had already read the page, the code, and the condition for passing. It was wrongly recorded as the answer of a person and as passed. The [specification](docs/SHOWCASE.md#one-minute-comprehension-test), the roadmap, and the progress file now say this. No code, page, or measurement changed.

### Phase 9C: causes of `BUSY` ([#24](https://github.com/AlGibran18/war-krs/pull/24))

- The application counts every `BUSY` by its cause, in the new metric `krs_busy_answers_total`.
- The 600 rushes of Phase 9B ran once more. All 56 `BUSY` answers had the same cause: no database connection became free within 2 seconds. None came from a lock, a slow statement, or a lost connection.
- Both README files explain this instead of saying that the cause is not known.

## [1.2.0](https://github.com/AlGibran18/war-krs/releases/tag/v1.2.0), 2 January 2027

One question, answered with a measurement: would a unique index be enough? The rules, the two older engines, and their reports are unchanged.

### Phase 9B: naive engine with a unique index ([#21](https://github.com/AlGibran18/war-krs/pull/21))

- A third engine, `naive_unique`, runs the code of the naive engine on tables with a unique index against repeated courses.
- 100 rushes with double clicks and 100 without, for all three engines. The index stopped every course saved twice, 21,083 in the rushes with double clicks. Still, 99 of these 100 rushes broke another rule. The safe engine broke none.
- The result is in both README files and on the deep dive.
- A database of version 1.1.1 is upgraded at the start of the application. A new migration adds the third schema and leaves the others alone.

## [1.1.1](https://github.com/AlGibran18/war-krs/releases/tag/v1.1.1), 2 January 2027

Small corrections of the public page. The rules, both engines, and the measurements are unchanged.

### Phase 9A: clear first screen ([#19](https://github.com/AlGibran18/war-krs/pull/19))

- The name of each engine stands inside its lecture hall, so that it is on the first screen of a laptop.
- While a visitor joins the rush, the counts of the 100 rushes are hidden. They looked like the result of the visitor.
- After the last rush, the page says that the shown one is the worst.
- The Indonesian pages address the visitor in one way, as "kamu".
- The last claims about tutorials are gone, from a comment in the code and from the report of Phase 7B. No number changed.
- New moving pictures in both README files.

## [1.1.0](https://github.com/AlGibran18/war-krs/releases/tag/v1.1.0), 1 January 2027

A new public page. The rules, both engines, and the measurements are the ones of version 1.0.0.

### README ([#17](https://github.com/AlGibran18/war-krs/pull/17))

- Both README files have a banner, a summary of the results, pictures of the demo, and a part about the quality of the engineering.
- `demo/pictures.mjs` draws these pictures from the saved reports.

### Phase 8E: closing ([#16](https://github.com/AlGibran18/war-krs/pull/16))

- Every number on the pages has a test at the place where it stands, in both languages.
- Tests for 12 more guards of the rules, the tables, and the checker. Each guard was broken once, and a test failed each time.
- On a phone, every button now brings its result onto the screen, and the pause button is on the first screen.
- The README says that only the safe engine was tested with crashes. Claims about tutorials are gone, because nothing proved them.
- Three older reports say that their "students over capacity" are enrollments.
- New moving pictures in both README files.
- The one-minute test with a person was not done. This entry first said that it had passed, which was wrong: an AI wrote the answer. See the correction under version 1.2.1.

### Phase 8D: new design ([#15](https://github.com/AlGibran18/war-krs/pull/15))

- Two lecture halls open the first page. They show the fullest class of all 100 smaller rushes, and visitors can join the rush.
- Both pages are dark blue with light parts, and have a new order and a logo.
- The replay moved to the deep dive with all its controls. Old links to a moment still open it.
- The wheel is gone.

### Phase 8C: experiment replay ([#14](https://github.com/AlGibran18/war-krs/pull/14))

- The replay moves one step back or forward, jumps to the next enrollment over the capacity, and has a third speed.
- Details of a class: its counts, both final results, and when it went over the capacity.
- A dashed line shows the naive engine without courses that were saved twice.
- A link opens the same run, step, and class. Every control works with the keyboard, the mouse, and touch.

### Phase 8B: foundation of the showcase ([#13](https://github.com/AlGibran18/war-krs/pull/13))

- Two pages per language, an overview and a deep dive, in a new design. The old addresses and anchors still work.
- A wheel and a seat grid replace the round lecture hall. They show only recorded steps, without an invented movement in between.
- The SQL on the page is read from the Kotlin code. Before, it was shortened by hand.
- Tests in a real browser compare every painted step with the recording, and check the layout, the keyboard, and the page without JavaScript.

## [1.0.0](https://github.com/AlGibran18/war-krs/releases/tag/v1.0.0), 29 December 2026

### Phase 7B: honest numbers ([#11](https://github.com/AlGibran18/war-krs/pull/11))

- Fixed: the README and the demo page called enrollments students. A student who was saved twice counted twice.
- The reports also count the different students per class, and the smaller rushes are measured with and without double clicks.
- Both engines measured again, with 6 load tests each. A measurement now stops when the clock of Docker is wrong.
- The README says what the naive engine lacks and that it is faster.
- Tests that tie every number in both README files to its sentence.

### Phase 7A: clock and missing tests ([#10](https://github.com/AlGibran18/war-krs/pull/10))

- Fixed: a clock that was set back could refuse the first students of a run, and could make the checker report violations that never happened.
- Tests for five guards that could be removed without a failing test.
- Leaving the queue is one script, and the load test measures the queue time with a clock that does not jump.

### Phase 6B: audit ([#9](https://github.com/AlGibran18/war-krs/pull/9), [report](docs/results/phase-6b-audit.md))

- README in English and Indonesian, with a recording and a list of all weaknesses.
- Tests that compare every result in both README files with the saved reports.
- A walk through the README from a clean clone, and a scan for secrets and known security holes.
- Fixed: one queue time in the README was rounded twice, 54 instead of 53 seconds.
- Fixed: the pictures of the demo page used the old color for violations.

### Phase 6A: public replay ([#8](https://github.com/AlGibran18/war-krs/pull/8))

- Demo page in two languages that replays the recorded rush.
- Measurement that explains why the naive engine fills seats faster, except for a part of one run.

### Phase 5B: load ([#7](https://github.com/AlGibran18/war-krs/pull/7))

- Load test with 10,000 simulated students through the queue, with one command.
- Prometheus and a Grafana dashboard.
- Fixed: the web server ran out of connections, and one enrollment took 55 seconds.

### Phase 5A: queue ([#6](https://github.com/AlGibran18/war-krs/pull/6))

- Queue in Redis that admits up to 200 students at the same time.
- 20 kills of Redis without a lost enrollment.

### Phase 4: crashes ([#5](https://github.com/AlGibran18/war-krs/pull/5))

- 20 kills each of the application and PostgreSQL without a lost enrollment.

### Phase 3: safe engine ([#3](https://github.com/AlGibran18/war-krs/pull/3), [#4](https://github.com/AlGibran18/war-krs/pull/4))

- Safe engine with a student lock and a conditional seat update.
- Signed permits, stored answers for repeated requests, cancellation, and time limits.
- 100 rushes of both engines: 100 oversold with the naive engine, 0 with the safe one.

### Phase 2: naive engine ([#2](https://github.com/AlGibran18/war-krs/pull/2))

- Naive engine, seed data, and the checker that counts violations.

### Phase 1: foundation ([#1](https://github.com/AlGibran18/war-krs/pull/1))

- Spring Boot application, tests with real databases, Docker Compose, and CI.
