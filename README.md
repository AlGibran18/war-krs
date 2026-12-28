# War KRS

A course registration simulator that stays correct while 10,000 simulated students compete for the same seats.

> **Status: the safe engine carried 10,000 students three times without a violation, and survived 60 crashes without losing an accepted enrollment.** The [public page](https://algibran18.github.io/war-krs/en/) replays the rush. The SQL strategy was tested in a small [prototype](prototype/README.md). Progress is in [docs/PROGRESS.md](docs/PROGRESS.md).

At Indonesian universities, "war KRS" is the rush when course registration (*Kartu Rencana Studi*) opens and everyone wants the same classes. A system that reads the free seats first and saves later can put 43 students in a class of 40.

This project sends the same rush to two engines:

- **Naive engine:** count, compare, save. It breaks.
- **Safe engine:** one PostgreSQL transaction with a student lock and a conditional seat update.

## Result so far

### 10,000 students

10,000 simulated students arrived within 60 seconds, went through the queue, and tried to enroll 4 times each. Both engines got the same requests, three times:

| | Naive | Safe |
| --- | ---: | ---: |
| Broken rules in each run | 352, 340, 340 | **0, 0, 0** |
| Students over capacity in each run | 10, 9, 6 | **0, 0, 0** |
| Accepted enrollments lost | 0 | 0 |
| Enrollment latency p95 in each run, ms | 140, 32, 83 | 59, 56, 134 |
| Longest time in the queue in each run, s | 56, 52, 53 | 54, 53, 55 |

The safe engine reached every target of the [requirements](docs/PRD.md):

| Target | Result | Reached |
| --- | --- | --- |
| No broken rule | 0 | Yes, in 3 of 3 runs |
| Enrollment latency p95 below 500 ms, without queue time | 56 to 134 ms | Yes, in 3 of 3 runs |
| Less than 0.1% server errors, including `BUSY` | 0 errors | Yes, in 3 of 3 runs |

The [report](docs/results/phase-5b-load.md) has every run. Everything, also the simulated students, ran on one laptop without a real network, so the figures are not those of a real server.

The first full load found a real problem: the web server accepted only 8,192 connections, and one enrollment took 55 seconds. The [report before the change](docs/results/phase-5b-before.md) shows it.

### 100 smaller rushes

Both engines got the same 100 rushes. Each one had 1,000 simulated students, up to 200 of them at the same time.

| | Naive | Safe |
| --- | ---: | ---: |
| Runs with an oversold section | **100 of 100** | **0 of 100** |
| Runs with any broken rule | 100 | 0 |
| Double clicks with two different answers | 31,608 | 0 |
| Requests | 479,726 | 479,726 |
| `BUSY` answers | 0 | 8 |

The fullest section of the naive engine had 44 students in 40 seats. The [report](docs/results/phase-3b-engines.md) has every rule, the computer, the versions, and the limits of the measurement. It ran on one laptop and says nothing about speed. The first measurement, of the naive engine alone, is [here](docs/results/phase-2-naive.md).

### Crashes

The application and PostgreSQL were each killed 20 times in the middle of a rush and started again. Then every request was sent once more with the same key.

| | Application killed | PostgreSQL killed |
| --- | ---: | ---: |
| Accepted enrollments lost | **0** | **0** |
| Broken rules | 0 | 0 |
| Answers that changed when repeated | 0 | 0 |
| Enrollments that were saved, but whose answer never arrived | 20 | 3 |

The last row is the hard case: the student does not know the result. Repeating the request with the same key returned the enrollment that already existed. The [report](docs/results/phase-4-crashes.md) has the details.

Not tested: a power failure or a broken disk, because only processes were killed and the operating system kept running. Also not tested are a crash while a run is created or finished, and a crash during cancellations.

### Queue

At most 200 students hold a permit at the same time. The others wait in Redis, in the order of their arrival. Redis knows nothing about seats, so losing it must not change any.

Redis was killed 20 times in the middle of a rush of 1,000 students, stayed away for 2 seconds, and came back empty:

| | 20 kills of Redis |
| --- | ---: |
| Accepted enrollments lost | **0** |
| Broken rules | 0 |
| Accepted answers while Redis was away | 3,615 |
| Valid permits that were refused | 0 |

The [report](docs/results/phase-5a-queue.md) has the details. The queue has weaknesses that version 1 accepts:

- When Redis stops, the order is lost, and the waiting students have to join again.
- A permit stays valid until it expires, for up to 2 minutes, also after its student has left or Redis was emptied. More than 200 students can then enroll at the same time.
- When Redis freezes instead of stopping, the application needs up to 2 seconds to notice. This was tested with single requests, not during a rush.

## Try it

You need Docker, and Java 17 or later to start Gradle. Gradle downloads Java 25 for the build by itself.

Run all tests against a real PostgreSQL and Redis:

```bash
./gradlew check
```

Measure both engines again. 100 runs of each took about 25 minutes on the laptop of the report, and the command replaces `phase-3b-engines` in `docs/results/`:

```bash
./gradlew rushReport -Pruns=100
```

Kill the application and PostgreSQL again, 20 times each. This took about 13 minutes, uses its own throwaway database, and replaces `phase-4-crashes` in `docs/results/`:

```bash
./gradlew crashReport -Pkills=20
```

Kill Redis again, 20 times. This took about 7 minutes and replaces `phase-5a-queue` in `docs/results/`:

```bash
./gradlew queueReport -Pkills=20
```

Send 10,000 students through both engines, 3 times each. This took about 15 minutes, needs about 6 GB of memory for Docker, and replaces `phase-5b-load` in `docs/results/`:

```bash
./gradlew loadReport -Pruns=3
```

A quick trial with 500 students writes its report to `load/output/results/`:

```bash
./gradlew loadReport -Pruns=1 -Pstudents=500
```

Build the public page from the saved reports and test it. This needs Node.js 24 and no packages:

```bash
node --test demo/test/*.test.mjs
node demo/build.mjs
```

Then open `demo/dist/index.html` in a browser. `node demo/preview.mjs` draws the picture for shared links with Chrome or Edge.

The application signs queue permits with a secret and does not start without it. Create the file `.env` with a random one, once. In Git Bash, Linux, or macOS:

```bash
echo "KRS_PERMIT_SECRET=$(openssl rand -hex 32)" > .env
```

In PowerShell:

```powershell
"KRS_PERMIT_SECRET=" + [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N") | Out-File -Encoding ascii .env
```

Then start the application, PostgreSQL, and Redis:

```bash
docker compose up --build --wait
curl http://127.0.0.1:8088/actuator/health
curl -X POST http://127.0.0.1:8088/api/v1/runs -H "Content-Type: application/json" -d '{"engine": "safe", "seed": 1, "students": 100}'
curl http://127.0.0.1:8088/api/v1/runs/1/sections
```

The answer to the second `curl` contains the `id` of the run. The commands here use run 1. Student 5 joins the queue, and asks for the permit:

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

Use `"engine": "naive"` for the naive engine.

To watch a run, start the dashboard as well and open <http://localhost:3008>. Stop it with the same option:

```bash
docker compose --profile monitoring up --build --wait
docker compose --profile monitoring down
```

All ports are published on `127.0.0.1` only. If a port is taken, set `KRS_APP_PORT` (8088), `KRS_POSTGRES_PORT` (5433), `KRS_REDIS_PORT` (6380), `KRS_PROMETHEUS_PORT` (9098), or `KRS_GRAFANA_PORT` (3008). The default database password is public and only meant for this local setup. Set `KRS_POSTGRES_PASSWORD` before the first start to use your own.

## Documents

- [Product requirements](docs/PRD.md): the problem, the business rules, and the targets
- [Technical design](docs/DESIGN.md): schema, transaction, queue, API, and failure behavior
- [Roadmap](docs/ROADMAP.md): the phases and when each one is done
- [Prototype](prototype/README.md): the first evidence, with its limits

All students, courses, and schedules are fictional. The project is not connected to any university.

## License

[MIT](LICENSE)
