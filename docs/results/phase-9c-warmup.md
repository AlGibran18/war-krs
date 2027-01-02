# `BUSY` after a fresh start: six trials

Each trial is one start of the application and PostgreSQL with `./gradlew rushReport -Pruns=3`, in turn with `-Pwarmup=1` and `-Pwarmup=10`. Every run is in [phase-9c-warmup.json](phase-9c-warmup.json). The rushes are the ones of the [full measurement](phase-9c-busy.md): 1000 simulated students, up to 200 of them at the same time.

The question is whether `BUSY` belongs to the first moments after a start.

| Trial | Warm-up rushes per engine | `BUSY` in the very first rush | Its slowest answer | `BUSY` in the other warm-up rushes | `BUSY` in the counted rushes | Slowest answer in them |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 36 | 3332 ms | 0 in 2 rushes | 0 in 18 rushes | 2045 ms |
| 2 | 10 | 60 | 3250 ms | 31 in 29 rushes | 1 in 18 rushes | 2069 ms |
| 3 | 1 | 65 | 3356 ms | 0 in 2 rushes | 0 in 18 rushes | 1863 ms |
| 4 | 10 | 10 | 3273 ms | 2 in 29 rushes | 0 in 18 rushes | 1673 ms |
| 5 | 1 | 7 | 3204 ms | 0 in 2 rushes | 0 in 18 rushes | 1808 ms |
| 6 | 10 | 2 | 3273 ms | 0 in 29 rushes | 0 in 18 rushes | 2008 ms |

All 214 `BUSY` answers have the cause `NO_CONNECTION`.

**Result:** the first rush after a start had `BUSY` answers in all six trials. Afterwards they were rare.

## Limits of these trials

- The first rush always belongs to the naive engine, because the order of the warm-up is fixed. So the first column is about the start and not about this engine.
- Trial 2 was slower than the others from its start to its end, also after the warm-up. The reason is not known.
- The trials were not meant to compare the engines. The full measurement does this.

## Environment

The clock of Docker was wrong by less than 1% in every trial. The exact values are in the JSON file.

| | |
| --- | --- |
| Commit | db717eca9f5945be043825732b8ebacf6a71b8fc |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
| Dates | 2027-01-02T04:06:11.487822800Z to 2027-01-02T04:31:11.820700500Z |
