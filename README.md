# War KRS

A course registration simulator that stays correct while 10,000 simulated students compete for the same seats.

> **Status: the safe engine takes seats correctly, but it is not measured yet.** Repeated requests, cancellation, and the queue follow. The SQL strategy was tested in a small [prototype](prototype/README.md). Progress is in [docs/PROGRESS.md](docs/PROGRESS.md).

At Indonesian universities, "war KRS" is the rush when course registration (*Kartu Rencana Studi*) opens and everyone wants the same classes. A system that reads the free seats first and saves later can put 43 students in a class of 40.

This project sends the same rush to two engines:

- **Naive engine:** count, compare, save. It breaks.
- **Safe engine:** one PostgreSQL transaction with a student lock and a conditional seat update.

## Result so far

The naive engine oversold at least one section in **100 of 100 runs**. The fullest section had 44 students in 40 seats.

Each run sent the requests of 1,000 simulated students, up to 200 of them at the same time, on one laptop. The [report](docs/results/phase-2-naive.md) has every rule, the computer, the versions, and the limits of the measurement. It says nothing about speed.

## Try it

You need Docker, and Java 17 or later to start Gradle. Gradle downloads Java 25 for the build by itself.

Run all tests against a real PostgreSQL and Redis:

```bash
./gradlew check
```

Measure the naive engine again. 100 runs took about 12 minutes on the laptop of the report, and the command replaces the files in `docs/results/`:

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
