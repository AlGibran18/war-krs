<img src="demo/logo.svg" alt="" width="64">

# War KRS

**English** · [Bahasa Indonesia](README.id.md)

A course registration simulator that stays correct while 10,000 simulated students compete for the same seats. Built with Kotlin, Spring Boot, PostgreSQL, and Redis.

### [Open the demo](https://algibran18.github.io/war-krs/en/)

[![Two lecture halls: with the naive engine, students had no seat in 96 of 100 rushes, with the safe engine in 0](docs/demo.gif)](https://algibran18.github.io/war-krs/en/)

At Indonesian universities, "war KRS" is the rush when course registration (*Kartu Rencana Studi*) opens and everyone wants the same classes. A system that reads the free seats first and saves later can put 44 students in a class of 40.

This project sends the same rush to two engines:

- **Naive engine:** count, compare, save, in a normal transaction without locks or an artificial delay. Each step is correct for one request at a time. Together they break the rules.
- **Safe engine:** one PostgreSQL transaction that locks the student and takes the seat with a conditional update.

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

**The naive engine is faster.** Its p50 and its p95 were lower in 6 of 6 runs. It also has no unique index against saving a course twice. With one, PostgreSQL would have refused the second copy, and 1,940 of the 2,094 broken rules are such copies.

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
  S[Simulated students] -->|join, wait for a permit| A[Application]
  S -->|enroll with the permit| A
  A -->|order of the queue| R[(Redis)]
  A -->|seats, rules, answers| P[(PostgreSQL)]
```

At most 200 students hold a permit at the same time, and the others wait in the queue. An enrollment is one transaction:

1. Lock the row of the student. A double click waits here.
2. Look for a stored answer to the same request. If there is one, return it.
3. Check the enrollment period, the course, the credits, and the schedule.
4. Take the seat: `UPDATE … SET enrolled_count = enrolled_count + 1 WHERE id = ? AND enrolled_count < capacity`.
5. Save the enrollment and the answer, commit, and only then respond.

### Design decisions

| Decision | Reason |
| --- | --- |
| Only PostgreSQL decides about seats | Redis can lose its data. The queue controls the pressure, not the correctness |
| Lock the student first, then the class | Credits and schedules span several rows, so no single constraint protects them. A fixed order prevents deadlocks |
| Lock the class last | The popular row stays locked as briefly as possible |
| Store the answer in the same transaction as the enrollment | After a crash, either both exist or neither does |
| A refusal is a result, not an exception | An exception would roll back the stored answer |

Every rule has a test that fails when its protection is removed. The [technical design](docs/DESIGN.md) has the details.

## Weaknesses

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
- The clock of Docker on this laptop can run about 5% too fast. The load test and the smaller rushes now check it and stop when it is wrong by more than 1%. The crash tests are older and did not check it.
- The rushes contain no cancellations. Separate concurrent tests cover them.
- In 1 of 3 older runs, a part of the lead of the naive engine is [not explained](docs/results/phase-6a-curve-analysis.md). It did not appear in the 6 newer runs.

## Try it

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

Use `"engine": "naive"` for the naive engine. To watch a run, add `--profile monitoring` to `docker compose up` and `down`, and open <http://localhost:3008>. Grafana needs a few seconds after the start.

All ports are published on `127.0.0.1` only. If a port is taken, set `KRS_APP_PORT` (8088), `KRS_POSTGRES_PORT` (5433), `KRS_REDIS_PORT` (6380), `KRS_PROMETHEUS_PORT` (9098), or `KRS_GRAFANA_PORT` (3008). The default database password is public and only meant for this local setup. Set `KRS_POSTGRES_PASSWORD` before the first start to use your own.

### Measure again

Close other programs first. Each command uses throwaway databases and replaces its report in `docs/results/`. The times are from the laptop of the reports:

| Command | Measures | Takes |
| --- | --- | --- |
| `./gradlew loadReport -Pruns=6` | 10,000 students through both engines. Needs about 6 GB of memory for Docker | 27 minutes |
| `./gradlew rushReport -Pruns=100` | 100 smaller rushes through both engines, with and without double clicks | 48 minutes |
| `./gradlew crashReport -Pkills=20` | Kills of the application and PostgreSQL | 13 minutes |
| `./gradlew queueReport -Pkills=20` | Kills of Redis | 7 minutes |

For a quick trial, use smaller numbers. `./gradlew loadReport -Pruns=1 -Pstudents=500` and `./gradlew rushReport -Pruns=2` write their reports to `load/output/results/`. The two crash commands replace the published reports, and the tests of the demo and the README then fail. `git restore docs/results` brings them back.

### Build the demo

This needs Node.js 24 and no packages. The tests also need Chrome or Edge, and `CHROME` can name its path. They compare the demo and this README with the reports:

```bash
node --test demo/test/*.test.mjs
node demo/build.mjs
```

Then open `demo/dist/index.html` in a browser.

## Documents

- [Product requirements](docs/PRD.md): the problem, the business rules, and the targets
- [Technical design](docs/DESIGN.md): schema, transaction, queue, API, and failure behavior
- [Roadmap](docs/ROADMAP.md) and [changelog](CHANGELOG.md): the phases, and what each one added
- [Prototype](prototype/README.md): the first evidence, with its limits

All students, courses, and schedules are fictional. The project is not connected to any university.

## License

[MIT](LICENSE)
