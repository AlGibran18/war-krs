# Naive engine: 100 runs

Written by `./gradlew rushReport -Pruns=100`. Every run is in [phase-2-naive.json](phase-2-naive.json).

**100 of 100 runs exceeded the capacity of at least one section.** The fullest section had
44 students in 40 seats.

Each run had 1000 simulated students, up to 200 of them at the same time, and seeds 1 to 100.
The load generator and the application shared one computer and one process, so this report says
nothing about speed.

One earlier run with seed 0 warmed up the application and is not counted. It had 39 `BUSY`
answers. The counted runs had 10, in 2 of the runs. `BUSY` means that no database
connection became free within 2 seconds, so nothing was recorded. It counts as a server error, and
the simulated students do not repeat it. The counted runs had 0 other server errors.

| Rule | Runs with a violation | Violations in all runs |
| --- | ---: | ---: |
| BR-01 | 100 | 501 |
| BR-03 | 100 | 22053 |
| BR-04 | 100 | 1338 |
| BR-05 | 52 | 92 |
| BR-06 | 0 | 0 |

| Answer | Requests in all runs |
| --- | ---: |
| ACCEPTED | 179405 |
| BUSY | 10 |
| COURSE_ALREADY_TAKEN | 24173 |
| CREDIT_LIMIT_EXCEEDED | 19376 |
| SCHEDULE_CONFLICT | 12600 |
| SECTION_FULL | 244162 |

| Environment | |
| --- | --- |
| Date | 2026-12-27T16:30:27.783243800Z |
| Commit | 643117fa2df2f8c99b2c112c3c32a1a66e4960f0 |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
