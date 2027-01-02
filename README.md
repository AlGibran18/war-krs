<p align="center">
  <a href="https://algibran18.github.io/war-krs/en/"><img src="docs/images/banner.png" alt="War KRS: the same requests put 44 students in a class of 40 seats with the naive engine, and 40 with the safe engine"></a>
</p>

<p align="center">
  <a href="https://algibran18.github.io/war-krs/en/"><img src="https://img.shields.io/badge/live_demo-open-2a3bc4" alt="Open the live demo"></a>
  <a href="https://github.com/AlGibran18/war-krs/actions/workflows/ci.yml"><img src="https://github.com/AlGibran18/war-krs/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://github.com/AlGibran18/war-krs/releases/latest"><img src="https://img.shields.io/github/v/release/AlGibran18/war-krs?color=2a3bc4" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/Kotlin-2.4-7F52FF?logo=kotlin&amp;logoColor=white" alt="Kotlin">
  <img src="https://img.shields.io/badge/Spring_Boot-4.2-6DB33F?logo=springboot&amp;logoColor=white" alt="Spring Boot">
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&amp;logoColor=white" alt="PostgreSQL">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2a3bc4" alt="MIT license"></a>
</p>

<p align="center"><b>English</b> · <a href="README.id.md">Bahasa Indonesia</a></p>

**War KRS** is a course registration simulator that stays correct while 10,000 simulated students compete for the same seats. It sends the same rush to two engines, and a checker counts every broken rule. Around that comparison is a complete backend: a virtual queue, safe repeats of a request, load tests, crash tests, and monitoring.

**[Open the live demo](https://algibran18.github.io/war-krs/en/)** to join a rush yourself, or go to the **[technical deep dive](https://algibran18.github.io/war-krs/en/engineering/)** for the SQL and the measurements. Both work without an account.

[At a glance](#at-a-glance) · [Results](#results) · [How it works](#how-it-works) · [Quick start](#quick-start) · [Design decisions](#design-decisions) · [Limitations](#limitations) · [Documentation](#documentation)

[![Two lecture halls: with the naive engine, students had no seat in 96 of 100 rushes, with the safe engine in 0](docs/demo.gif)](https://algibran18.github.io/war-krs/en/)

## At a glance

| | |
| --- | --- |
| **Correct** | 0 broken rules in 6 load tests of the safe engine, each with 10,000 simulated students |
| **Compared** | In 100 smaller rushes with the same requests, students had no seat in 96 with the naive engine, and in 0 with the safe one |
| **Survived crashes** | 60 kills of the application, PostgreSQL, and Redis, and 0 accepted enrollments lost |
| **Fast enough** | p95 of at most 214 ms in the load tests, with a target below 500 ms |
| **Main weakness** | Everything ran on one laptop without a real network, and there is no login |

## Problem and solution

At Indonesian universities, "war KRS" is the rush when course registration (*Kartu Rencana Studi*) opens and everyone wants the same classes. A system that reads the free seats first and saves later can put 44 students in a class of 40.

| Engine | What it does | Under a rush |
| --- | --- | --- |
| **Naive** | Count, compare, save, in a normal transaction without locks or an artificial delay | Each step is correct for one request at a time. Together they break the rules |
| **Safe** | One transaction that locks the student and takes the seat with a conditional update | The next request waits for its turn, and then sees the real number of seats |

The difference in SQL, shortened:

```sql
-- Naive: count the seats, and save later
SELECT count(*) FROM enrollments WHERE section_id = ? AND cancelled_at IS NULL;
-- Another request can slip in here
INSERT INTO enrollments (student_id, section_id, …) VALUES (?, ?, …);

-- Safe: check and take the seat in one statement
UPDATE sections SET enrolled_count = enrolled_count + 1
WHERE id = ? AND enrolled_count < capacity
RETURNING id;
```

## See it happen

**Try to put two students in one seat.** Move the time between two clicks and watch both engines decide. This part is an illustration. It runs in the browser and shows the SQL from the Kotlin code.

[![Two students want the last seat: the naive engine accepts both, the safe engine lets the second one wait and then refuses](docs/images/race.png)](https://algibran18.github.io/war-krs/en/engineering/)

<details>
<summary><b>Replay a recorded load test</b>: every class and every seat, step by step</summary>

[![Replay of a load test: the naive engine has classes over the capacity, the safe engine has none](docs/images/replay.png)](https://algibran18.github.io/war-krs/en/engineering/)

The replay jumps to each enrollment over the capacity, and a link can point to any moment.

</details>

## Results

### 10,000 students

10,000 simulated students arrived within 60 seconds, went through the queue, and tried to enroll 4 times each. Both engines got the same requests in 6 runs:

| | Naive | Safe |
| --- | ---: | ---: |
| Broken rules in each run | 310, 345, 349, 355, 346, 389 | **0, 0, 0, 0, 0, 0** |
| Enrollments over capacity in each run | 7, 10, 6, 8, 9, 13 | **0, 0, 0, 0, 0, 0** |
| Accepted enrollments lost | 0 | 0 |
| Enrollment latency p50 in each run, ms | 6, 5, 4, 4, 4, 4 | 11, 9, 7, 7, 7, 7 |
| Enrollment latency p95 in each run, ms | 162, 66, 27, 32, 27, 31 | 214, 113, 78, 82, 53, 47 |
| Longest time in the queue in each run, s | 54, 51, 51, 51, 51, 51 | 56, 53, 52, 52, 52, 52 |

p50 and p95 are the times that 50% and 95% of the requests stay below.

**An enrollment is not a student.** The naive engine saved many double clicks twice. It accepted 2,006 to 2,013 enrollments for 2,000 seats, but only 1,658 to 1,720 remain when each student counts once per class. In these runs, no class had more different students than seats. The smaller rushes below show that this happens too.

**The naive engine is faster.** Its p50 and its p95 were lower in 6 of 6 runs. It also has no unique index against saving a course twice. With one, PostgreSQL would have refused the second copy, and 1,940 of the 2,094 broken rules are such copies. [The index alone is not enough](#is-a-unique-index-enough), as a third engine shows.

The safe engine reached every target:

| Target | Result | Reached |
| --- | --- | --- |
| No broken rule | 0 | Yes, in 6 of 6 runs |
| Enrollment latency p95 below 500 ms, without queue time | 47 to 214 ms | Yes, in 6 of 6 runs |
| Less than 0.1% server errors, including `BUSY` | 0 errors | Yes, in 6 of 6 runs |

Its slowest single enrollment took 0.9 seconds, and 2.4 seconds in [older runs](docs/results/phase-6a-curve.md). The first full load had found a real problem: the web server ran out of connections, and one enrollment took 55 seconds. See the reports [before](docs/results/phase-5b-before.md) the change and [now](docs/results/phase-7b-load.md).

### 100 smaller rushes

Each rush had 1,000 simulated students, up to 200 of them at the same time. Every rush was sent twice to each engine: once with double clicks, and once with every request sent a single time, so that the race between different students is visible:

| | Naive | Safe | Naive, no double clicks | Safe, no double clicks |
| --- | ---: | ---: | ---: | ---: |
| Rushes with more enrollments than seats in a class | 99 of 100 | **0 of 100** | 97 of 100 | **0 of 100** |
| Rushes with more different students than seats in a class | 4 of 100 | **0 of 100** | **96 of 100** | **0 of 100** |
| Rushes with any broken rule | 100 of 100 | **0 of 100** | 100 of 100 | **0 of 100** |
| Double clicks with two different answers | 31,593 | 0 | – | – |
| `BUSY` answers | 0 | 1 | 0 | 0 |

Without double clicks, the fullest class of the naive engine had 44 different students in 40 seats. The naive engine stores no answers, so it answers a double click differently even without a race. [Report](docs/results/phase-7b-rushes.md)

### Is a unique index enough?

No. A third engine answers this question. It runs the code of the naive engine, but a unique index lets PostgreSQL refuse a course that the student already has. All three engines got the same requests in 100 rushes with double clicks and 100 without. These are the broken rules of all rushes together:

| | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| Course saved twice | 21,083 | 0 | **0** |
| Class over capacity | 463 | 225 | **0** |
| Over the credit limit | 1,243 | 369 | **0** |
| Schedule conflict | 82 | 61 | **0** |
| Rushes with any broken rule | 100 of 100 | 99 of 100 | **0 of 100** |
| Course saved twice, no double clicks | 157 | 0 | **0** |
| Class over capacity, no double clicks | 240 | 244 | **0** |
| Over the credit limit, no double clicks | 449 | 418 | **0** |
| Schedule conflict, no double clicks | 58 | 63 | **0** |
| Rushes with any broken rule, no double clicks | 100 of 100 | 100 of 100 | **0 of 100** |

**The index does exactly one job.** No course was saved twice any more. It only compares the rows of one student for one course, so it cannot see the last seat, the credits, or the schedule. Without double clicks, it did not reduce the classes that were too full: 240 over capacity without it, and 244 with it. With double clicks there were fewer, because the copies no longer fill the classes.

This is a later measurement than the one above, so the naive engine has slightly different numbers. 323 of 2,639,178 requests got `BUSY`, which means no definite answer. Their causes were not recorded, so the next part measures again. The older measurement had 1. [Report](docs/results/phase-9b-rushes.md)

### Why does a request get no answer?

`BUSY` tells a student that there is no definite answer yet, and to send the same request again. The same rushes ran once more with all three engines, and this time the application counted the causes. 56 of 2,639,178 requests got `BUSY`, in 18 of 600 rushes, and all for one reason:

| Cause | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| No free database connection within 2 seconds | 4 | 14 | 38 |
| A lock, a slow statement, a lost connection, or Redis | 0 | 0 | 0 |

**The rush uses up the database connections.** Up to 200 students share 20 connections. The wait is often long, and a small delay is then enough: 17 of the 18 rushes with a `BUSY` belong to the slowest quarter of their engine. In trials, the first rush after a start had `BUSY` answers 6 of 6 times. On average, 14 to 16 connections waited for the next command of the application, and not for PostgreSQL. The next part shows why.

The limit stays as it is, because a longer one would only hide the wait. A student who repeats the request loses nothing: tests cause each of these failures of the database on purpose, and the safe engine then answers the same key and saves the enrollment once. [Report](docs/results/phase-9c-busy.md) · [Trials](docs/results/phase-9c-warmup.md)

### Would more connections help?

Only where the way to the database is long. The same rushes ran with three sizes of the connection pool, and with the application in three places. PostgreSQL was always in Docker. One rush of the safe engine took:

| Place of the application | 20 connections | 40 connections | 80 connections |
| --- | ---: | ---: | ---: |
| Windows, in the process of the students | 7.3 s | 5.9 s | 5.2 s |
| Windows, in a process of its own | 8.3 s | 7.2 s | 6.3 s |
| Docker, next to PostgreSQL | 4.2 s | 4.0 s | 3.7 s |

- **The way was the problem, not the students.** A request keeps its connection for about ten round trips to PostgreSQL. From Windows into Docker, one empty round trip took 2.5 ms during a rush. In Docker, a transaction took 16.5 ms instead of 29.7 ms, and the rushes were 46% faster with the same 20 connections, in 8 of 8 comparisons. A process of its own did not make the application faster.
- **A larger pool hides a long way.** On Windows, 80 connections made the rushes 31% and 21% faster, although each transaction then took about three times as long. In Docker, there was no clear gain: 80 connections were faster in only 4 of 8 comparisons.

A rule from before the measurement looked only at Windows, and 80 connections fulfil it. The setting still stays at 20, because Docker Compose runs the application next to PostgreSQL. The safe engine broke no rule with any size. [Report](docs/results/phase-9d-pool.md)

### 60 crashes

Each component was killed 20 times in the middle of a rush of 1,000 students. Only the safe engine was tested this way. The application and PostgreSQL were started again at once. Redis stayed away for 2 seconds and came back empty:

| | Application | PostgreSQL | Redis |
| --- | ---: | ---: | ---: |
| Accepted enrollments lost | **0** | **0** | **0** |
| Broken rules | 0 | 0 | 0 |
| Saved, but the answer never arrived | 20 | 3 | – |

The last row is the hard case: the student does not know the result. Sending the same request again returned the enrollment that already existed. Reports: [application and PostgreSQL](docs/results/phase-4-crashes.md), [Redis](docs/results/phase-5a-queue.md)

## How it works

```mermaid
flowchart LR
  S["Simulated students<br/>k6"] -->|"1. join, wait for a permit"| Q
  S -->|"2. enroll with the permit"| E
  subgraph app["Application: Kotlin, Spring Boot"]
    Q["Virtual queue"]
    E["Engine<br/>naive or safe"]
    C["Checker<br/>counts broken rules"]
  end
  Q -->|order of the queue| R[("Redis")]
  E -->|seats, rules, answers| P[("PostgreSQL")]
  C -->|reads after the run| P
  app -->|metrics| M["Prometheus<br/>+ Grafana"]
```

At most 200 students hold a permit at the same time, and the others wait in the queue. An enrollment is one transaction:

1. Lock the row of the student. A double click waits here.
2. Look for a stored answer to the same request. If there is one, return it.
3. Check the enrollment period, the course, the credits, and the schedule.
4. Take the seat: `UPDATE … SET enrolled_count = enrolled_count + 1 WHERE id = ? AND enrolled_count < capacity`.
5. Save the enrollment and the answer, commit, and only then respond.

**Built with** Kotlin, Spring Boot, PostgreSQL, Redis, Testcontainers, k6, Docker Compose, Prometheus, Grafana, and GitHub Actions. The demo is plain HTML, CSS, and JavaScript.

## Design decisions

| Decision | Reason |
| --- | --- |
| Only PostgreSQL decides about seats | Redis can lose its data. The queue controls the pressure, not the correctness |
| Lock the student first, then the class | Credits and schedules span several rows, so no single constraint protects them. A fixed order prevents deadlocks |
| Lock the class last | The popular row stays locked as briefly as possible |
| Store the answer in the same transaction as the enrollment | After a crash, either both exist or neither does |
| A refusal is a result, not an exception | An exception would roll back the stored answer |

The [technical design](docs/DESIGN.md) has the details.

## Engineering quality

- **Real databases.** There are more than 100 backend tests. Those that need PostgreSQL or Redis use the real ones in containers, not replacements in memory. Concurrent tests start their requests together with a barrier instead of waiting for a fixed time.
- **Tests that can fail.** Every rule has a test that fails when its protection is removed.
- **A load test in CI.** Every pull request starts the system with Docker Compose and sends a rush of 500 simulated students through both engines.
- **Numbers with a source.** Tests compare the results in this README and in the demo with the saved reports. A wrong number makes the CI fail.
- **Measurements that refuse to lie.** The load test stops when the clock of Docker is wrong, because every time would be wrong too.
- **Fixed versions.** Docker images are pinned by digest and GitHub Actions by commit.

## Limitations

**Of the application**

- There is no login. Whoever can reach the API can act as any student, so it is only published on `127.0.0.1`.
- It runs as one instance. The queue was tested with two, but finishing a run uses a lock in the memory of one application.
- When Redis stops, the order of the queue is lost, and the waiting students have to join again.
- A permit stays valid until it expires, for up to 2 minutes, also after its student has left or Redis was emptied. More than 200 students can then enroll at the same time. The seats stay correct.
- When Redis freezes instead of stopping, the application needs up to 2 seconds to notice. This was tested with single requests, not during a rush.
- When the clock of the computer is set back exactly at a scheduled opening or closing, requests in that moment can be refused or accepted wrongly.

**Of the evidence**

- Everything, also the simulated students, ran on one laptop without a real network. The figures are not those of a real server.
- Only programs were killed. A power failure or a broken disk was not tested, and neither was a crash during a cancellation or while a run is created or finished.
- The clock of Docker on this laptop can run several percent too fast. The load test and the smaller rushes now check it and stop when it is wrong by more than 1%. The crash tests are older and did not check it.
- The rushes contain no cancellations. Separate concurrent tests cover them.
- In 1 of 3 older runs, a part of the lead of the naive engine is [not explained](docs/results/phase-6a-curve-analysis.md). It did not appear in the 6 newer runs.

## Quick start

You need Docker, and Java 17 or later to start Gradle. Gradle downloads Java 25 for the build by itself. On Windows, use Git Bash for the commands.

Run all tests against a real PostgreSQL and Redis:

```bash
./gradlew check
```

The application signs permits with a secret and does not start without it. Create the file `.env` with a random one, once:

```bash
echo "KRS_PERMIT_SECRET=$(openssl rand -hex 32)" > .env
```

Start the application, PostgreSQL, and Redis, and create a run:

```bash
docker compose up --build --wait
curl -X POST http://127.0.0.1:8088/api/v1/runs -H "Content-Type: application/json" -d '{"engine": "safe", "seed": 1, "students": 100}'
```

The answer contains the `id` of the run. The commands here use run 1. Student 5 joins the queue and asks for the permit:

```bash
curl -X POST http://127.0.0.1:8088/api/v1/runs/1/queue -H "Content-Type: application/json" -d '{"studentId": 5}'
curl http://127.0.0.1:8088/api/v1/runs/1/queue/5
```

Enroll with the `permit` from that answer within 2 minutes. Sending the same command again returns the same enrollment:

```bash
curl -X POST http://127.0.0.1:8088/api/v1/runs/1/enrollments -H "X-Queue-Permit: <permit>" -H "Idempotency-Key: 6f1c2a9e-3b0d-4c5e-9a57-2f8f4f0f7d11" -H "Content-Type: application/json" -d '{"sectionId": 12}'
```

Finish the run to see the report of the checker, and stop everything:

```bash
curl -X POST http://127.0.0.1:8088/api/v1/runs/1/finish
docker compose down
```

<details>
<summary><b>The naive engine, monitoring, and other ports</b></summary>

Use `"engine": "naive"` for the naive engine, or `"naive_unique"` for the one with a unique index. To watch a run, add `--profile monitoring` to `docker compose up` and `down`, and open <http://localhost:3008>. Grafana needs a few seconds after the start.

All ports are published on `127.0.0.1` only. If a port is taken, set `KRS_APP_PORT` (8088), `KRS_POSTGRES_PORT` (5433), `KRS_REDIS_PORT` (6380), `KRS_PROMETHEUS_PORT` (9098), or `KRS_GRAFANA_PORT` (3008). The default database password is public and only meant for this local setup. Set `KRS_POSTGRES_PASSWORD` before the first start to use your own.

</details>

### Measure again

<details>
<summary><b>Commands for all measurements</b></summary>

Close other programs first. Each command uses throwaway databases and replaces its report in `docs/results/`. The times are from the laptop of the reports:

| Command | Measures | Takes |
| --- | --- | --- |
| `./gradlew loadReport -Pruns=6` | 10,000 students through both engines. Needs about 6 GB of memory for Docker | 27 minutes |
| `./gradlew rushReport -Pruns=100` | 100 smaller rushes through the naive engine, the one with a unique index, and the safe engine, with and without double clicks | 91 minutes |
| `./gradlew poolReport -Pblocks=4` | Three sizes of the connection pool, with the application in three places | 40 minutes |
| `./gradlew crashReport -Pkills=20` | Kills of the application and PostgreSQL | 13 minutes |
| `./gradlew queueReport -Pkills=20` | Kills of Redis | 7 minutes |

For a quick trial, use smaller numbers. `./gradlew loadReport -Pruns=1 -Pstudents=500` and `./gradlew rushReport -Pruns=2` write their reports to `load/output/results/`. The two crash commands replace the published reports, and the tests of the demo and the README then fail. `git restore docs/results` brings them back.

</details>

<details>
<summary><b>Build the demo</b></summary>

This needs Node.js 24 and no packages. The tests also need Chrome or Edge, and `CHROME` can name its path. They compare the demo and this README with the reports:

```bash
node --test demo/test/*.test.mjs
node demo/build.mjs
```

Then open `demo/dist/index.html` in a browser. `node demo/pictures.mjs` draws the pictures of this README again.

</details>

## Repository

```text
app/         application and backend tests (Kotlin)
demo/        public demo, its tests, and the pictures of this README
docs/        requirements, design, roadmap, and saved reports
load/        load test with k6
monitoring/  Prometheus and the Grafana dashboard
prototype/   the first evidence
```

## Documentation

| Topic | Documents |
| --- | --- |
| Start here | [Product requirements](docs/PRD.md) · [Technical design](docs/DESIGN.md) · [Specification of the demo](docs/SHOWCASE.md) |
| Evidence | [Load test](docs/results/phase-7b-load.md) · [Smaller rushes](docs/results/phase-7b-rushes.md) · [Unique index](docs/results/phase-9b-rushes.md) · [Causes of `BUSY`](docs/results/phase-9c-busy.md) · [Connection pool](docs/results/phase-9d-pool.md) · [Crashes](docs/results/phase-4-crashes.md) · [Redis](docs/results/phase-5a-queue.md) · [Prototype](prototype/README.md) |
| Project | [Changelog](CHANGELOG.md) · [Roadmap](docs/ROADMAP.md) · [Ideas](docs/IDEAS.md) |

All students, courses, and schedules are fictional. The project is not connected to any university.

## License

[MIT](LICENSE). Built by [Al Gibran](https://github.com/AlGibran18).
