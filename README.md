# War KRS

**English** · [Bahasa Indonesia](README.id.md)

A course registration simulator that stays correct while 10,000 simulated students compete for the same seats. Built with Kotlin, Spring Boot, PostgreSQL, and Redis.

### [Open the demo](https://algibran18.github.io/war-krs/en/)

[![Recording: the naive engine puts 2,010 students in 2,000 seats, the safe engine stops at 2,000](docs/demo.gif)](https://algibran18.github.io/war-krs/en/)

At Indonesian universities, "war KRS" is the rush when course registration (*Kartu Rencana Studi*) opens and everyone wants the same classes. A system that reads the free seats first and saves later can put 43 students in a class of 40.

This project sends the same rush to two engines:

- **Naive engine:** count, compare, save. This is the pattern of many tutorials, without any artificial delay. It breaks.
- **Safe engine:** one PostgreSQL transaction that locks the student and takes the seat with a conditional update.

## Results

### 10,000 students

10,000 simulated students arrived within 60 seconds, went through the queue, and tried to enroll 4 times each. Both engines got the same requests, three times:

| | Naive | Safe |
| --- | ---: | ---: |
| Broken rules in each run | 352, 340, 340 | **0, 0, 0** |
| Students over capacity in each run | 10, 9, 6 | **0, 0, 0** |
| Accepted enrollments lost | 0 | 0 |
| Enrollment latency p95 in each run, ms | 140, 32, 83 | 59, 56, 134 |
| Longest time in the queue in each run, s | 56, 52, 53 | 53, 53, 55 |

p95 is the time that 95% of the requests stay below. Three more runs, made later for the [analysis of the curve](docs/results/phase-6a-curve-analysis.md), were partly slower, so the targets are judged by all 6 runs of the safe engine:

| Target | Result | Reached |
| --- | --- | --- |
| No broken rule | 0 | Yes, in 6 of 6 runs |
| Enrollment latency p95 below 500 ms, without queue time | 56 to 197 ms | Yes, in 6 of 6 runs |
| Less than 0.1% server errors, including `BUSY` | 0 errors | Yes, in 6 of 6 runs |

The slowest single enrollment took 2.4 seconds. The first full load had found a real problem: the web server ran out of connections, and one enrollment took 55 seconds. See the reports [before](docs/results/phase-5b-before.md) and [after](docs/results/phase-5b-load.md) the change.

### 100 smaller rushes

Each rush had 1,000 simulated students, up to 200 of them at the same time:

| | Naive | Safe |
| --- | ---: | ---: |
| Runs with an oversold section | **100 of 100** | **0 of 100** |
| Runs with any broken rule | 100 | 0 |
| Double clicks with two different answers | 31,608 | 0 |
| `BUSY` answers | 0 | 8 |

The fullest section of the naive engine had 44 students in 40 seats. [Report](docs/results/phase-3b-engines.md)

### 60 crashes

Each component was killed 20 times in the middle of a rush of 1,000 students. The application and PostgreSQL were started again at once. Redis stayed away for 2 seconds and came back empty:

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
- The clock of Docker on this laptop can run about 5% too fast. It is unknown whether this was so during the measurements.
- The rushes contain no cancellations. Separate concurrent tests cover them.
- In 1 of 3 runs, a part of the lead of the naive engine is [not explained](docs/results/phase-6a-curve-analysis.md).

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

Each command uses throwaway databases and replaces its report in `docs/results/`. The times are from the laptop of the reports:

| Command | Measures | Takes |
| --- | --- | --- |
| `./gradlew loadReport -Pruns=3` | 10,000 students through both engines. Needs about 6 GB of memory for Docker | 15 minutes |
| `./gradlew rushReport -Pruns=100` | 100 smaller rushes through both engines | 25 minutes |
| `./gradlew crashReport -Pkills=20` | Kills of the application and PostgreSQL | 13 minutes |
| `./gradlew queueReport -Pkills=20` | Kills of Redis | 7 minutes |

For a quick trial, use smaller numbers. `./gradlew loadReport -Pruns=1 -Pstudents=500` writes its report to `load/output/results/`. The other commands replace the published reports, and the tests of the demo and the README then fail. `git restore docs/results` brings them back.

### Build the demo

This needs Node.js 24 and no packages. The tests compare the demo and this README with the reports:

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
