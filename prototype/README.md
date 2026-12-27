# Prototype

This Python prototype tested the SQL strategy before the application was written. It is evidence for the design, not part of the application.

## Results

Measured on 27 December 2026 with PostgreSQL 16.16, Python 3.13, 2 CPU cores, and 32 connections. Every run had 300 students and 12 sections of 20 seats, and about 60% of the attempts went to 3 sections. The credit limit was lowered to 8 so that the rule was tested often.

| Violations found | Naive, 100 runs | Safe without the student lock, 20 runs | Safe, 100 runs |
| --- | ---: | ---: | ---: |
| Section over capacity | 470 | 0 | 0 |
| Same course taken twice | 4,549 | 0 | 0 |
| Credit limit exceeded | 3,436 | 429 | 0 |
| Schedule conflict | 5,940 | 97 | 0 |
| Repeated click with a different answer | 6,548 | 0 | 0 |
| Runs without any violation | 0 | 0 | 100 |

Without the student lock, 82 transactions also failed with a deadlock.

In a separate test, PostgreSQL was killed 20 times during a rush. All 2,079 enrollments that had been answered with "accepted" were still there after the restart. Sending every request again with the same key caused no violations.

The naive engine exceeded a section's capacity in 99 of 100 runs. Thread timing differs between runs, so the violation counts change a little each time.

## What this does not show

- Latency over HTTP or with 10,000 students
- Permit checks in the enrollment path
- The application or Redis stopping during a run
- Power loss: only the database process was killed

## Files

| File | Purpose |
| --- | --- |
| `schema.sql` | The schema of the safe engine |
| `strategies.py` | The rush, the strategies, and the violation checks |
| `rules_check.py` | Single checks for BR-05, BR-06, and BR-08 to BR-10 |
| `crash_check.py` | Kills PostgreSQL during a rush. Only for a disposable Linux container |
| `join.lua`, `admit.lua` | The Redis queue scripts, checked by hand on a local Redis |

## Run it

**Use an empty database. The `public` schema is dropped before every run.**

```bash
docker run --rm -d --name krs-scratch -e POSTGRES_PASSWORD=scratch -p 127.0.0.1:5544:5432 postgres:16
pip install "psycopg[binary]"
python prototype/strategies.py "host=localhost port=5544 user=postgres password=scratch dbname=postgres" naive 10
python prototype/strategies.py "host=localhost port=5544 user=postgres password=scratch dbname=postgres" safe 10
docker stop krs-scratch
```
