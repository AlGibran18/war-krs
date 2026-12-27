# War KRS

A course registration simulator that stays correct while 10,000 simulated students compete for the same seats.

> **Status: the safe engine survived 100 rushes without a violation.** Crash tests, the queue, and the full load of 10,000 students follow. The SQL strategy was tested in a small [prototype](prototype/README.md). Progress is in [docs/PROGRESS.md](docs/PROGRESS.md).

At Indonesian universities, "war KRS" is the rush when course registration (*Kartu Rencana Studi*) opens and everyone wants the same classes. A system that reads the free seats first and saves later can put 43 students in a class of 40.

This project sends the same rush to two engines:

- **Naive engine:** count, compare, save. It breaks.
- **Safe engine:** one PostgreSQL transaction with a student lock and a conditional seat update.

## Result so far

Both engines got the same 100 rushes. Each one had 1,000 simulated students, up to 200 of them at the same time.

| | Naive | Safe |
| --- | ---: | ---: |
| Runs with an oversold section | **100 of 100** | **0 of 100** |
| Runs with any broken rule | 100 | 0 |
| Double clicks with two different answers | 31,608 | 0 |
| Requests | 479,726 | 479,726 |
| `BUSY` answers | 0 | 8 |

The fullest section of the naive engine had 44 students in 40 seats. The [report](docs/results/phase-3b-engines.md) has every rule, the computer, the versions, and the limits of the measurement. It ran on one laptop and says nothing about speed. The first measurement, of the naive engine alone, is [here](docs/results/phase-2-naive.md).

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
curl -X POST http://127.0.0.1:8088/api/v1/runs -H "Content-Type: application/json" -d '{"engine": "naive", "seed": 1, "students": 100}'
curl http://127.0.0.1:8088/api/v1/runs/1/sections
docker compose down
```

Use `"engine": "safe"` for the safe engine. Enrolling needs a signed permit, and only the tests can create one until the queue exists.

All ports are published on `127.0.0.1` only. If a port is taken, set `KRS_APP_PORT` (8088), `KRS_POSTGRES_PORT` (5433), or `KRS_REDIS_PORT` (6380). The default database password is public and only meant for this local setup. Set `KRS_POSTGRES_PASSWORD` before the first start to use your own.

## Documents

- [Product requirements](docs/PRD.md): the problem, the business rules, and the targets
- [Technical design](docs/DESIGN.md): schema, transaction, queue, API, and failure behavior
- [Roadmap](docs/ROADMAP.md): the phases and when each one is done
- [Prototype](prototype/README.md): the first evidence, with its limits

All students, courses, and schedules are fictional. The project is not connected to any university.

## License

[MIT](LICENSE)
