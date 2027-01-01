# Load test: 10,000 students

Written by `./gradlew loadReport -Pruns=1`. Every number is in [phase-5b-before.json](phase-5b-before.json), and the seats over time are in [phase-5b-before-replay](phase-5b-before-replay).

**Safe engine: 0 violations. Naive engine: 348 violations, and 12 students over capacity.** This page shows every run, not only the best one.

**Correction of 1 January 2027:** "students over capacity" on this page means enrollments over capacity. The naive engine saved some students twice in the same class. The numbers have not changed.

10,000 simulated students arrived within 60 seconds. Each one joined the queue, asked for the position once per second, tried to enroll 4 times with 500 ms between the steps, and left. Both engines got the same requests for each seed, with the same settings, and took turns in going first.

## Targets of the safe engine

| Target | Reached in |
| --- | --- |
| No violation | 1 of 1 runs |
| p95 of the enrollment latency below 500 ms, without queue time | 1 of 1 runs |
| Less than 0.1% server errors, including `BUSY` | 0 of 1 runs |

## Speed

| | Naive 1 | Safe 1 |
| --- | ---: | ---: |
| Enrollment p50, ms | 4 | 7 |
| **Enrollment p95, ms** | 47 | 39 |
| Enrollment p99, ms | 1008 | 1129 |
| Slowest enrollment, ms | 25808 | 55485 |
| Queue time p50, s | 25.1 | 24.2 |
| Queue time p95, s | 69.2 | 70.3 |
| Longest queue time, s | 90.8 | 97.7 |
| Longest queue, students | 2723 | 2723 |

The latency is measured by k6, from sending a request to the end of its answer. A student first sees the permit about a second after joining, because students ask once per second.

## Correctness

| | Naive 1 | Safe 1 |
| --- | ---: | ---: |
| Violations of BR-01 | 10 | 0 |
| Violations of BR-03 | 323 | 0 |
| Violations of BR-04 | 15 | 0 |
| Violations of BR-05 | 0 | 0 |
| Violations of BR-06 | 0 | 0 |
| Violations of seat counter | not used | 0 |
| Students over capacity | 12 | 0 |
| Accepted enrollments | 2012 | 2000 |
| **Accepted enrollments lost** | 0 | 0 |
| Enrollments that no student knows of | 0 | 0 |
| Double clicks with two different answers | 357 | 0 |

## Answers

| | Naive 1 | Safe 1 |
| --- | ---: | ---: |
| `ACCEPTED` | 2012 | 2407 |
| `COURSE_ALREADY_TAKEN` | 180 | 186 |
| `CREDIT_LIMIT_EXCEEDED` | 664 | 662 |
| `NO_RESPONSE` | 0 | 1 |
| `SCHEDULE_CONFLICT` | 121 | 144 |
| `SECTION_FULL` | 44991 | 44568 |
| Errors while enrolling | 0.000% | 0.002% |
| Requests to the queue | 194482 | 198393 |
| Errors of the queue | 1.219% | 1.118% |

An error is `BUSY`, any other status 5xx, or no response. An accepted double click counts twice under `ACCEPTED` when the safe engine repeats its answer.

## Computer during the runs

| | Naive 1 | Safe 1 |
| --- | ---: | ---: |
| Application, average and highest CPU | 206%, 362% | 199%, 357% |
| PostgreSQL, average and highest CPU | 71%, 115% | 82%, 134% |
| Redis, average and highest CPU | 17%, 32% | 17%, 33% |
| k6, average and highest CPU | 167%, 1065% | 184%, 942% |
| Application, highest memory, MiB | 925 | 970 |
| PostgreSQL, highest memory, MiB | 114 | 132 |
| Redis, highest memory, MiB | 19 | 19 |
| k6, highest memory, MiB | 3438 | 3360 |
| Students that k6 did not start | 0 | 0 |
| Arrival later than planned, p95 and highest, ms | 2329, 2363 | 3132, 3144 |
| Students who finished | 10000 | 10000 |
| Highest number of students at the same time | 4883 | 4826 |

100% is one of the 12 logical processors. Docker was asked about every 2 seconds, so a shorter peak can be missing.

## Limits of this measurement

- k6, the application, PostgreSQL, Redis, and Prometheus shared one computer and competed for its processors.
- All requests stayed inside this computer, so there was no real network.
- The latency contains the time in which a request waits for a free thread of the application. While thousands of students ask for their position, all 200 threads can be in use.
- The rush contains no cancellations. Separate concurrent tests cover them.
- Students do not repeat a request to enroll that got no definite answer. It counts as an error.
- One earlier run of each engine with fewer students warmed up the application and is not counted.

## Environment

| | |
| --- | --- |
| Date | 2026-12-28T05:30:57.077834300Z |
| Commit | 9d57365513c78d77248174112e5bd65f320dcc6f |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | OpenJDK 64-Bit Server VM Temurin-25.0.5.1+2 (build 25.0.5.1+2-LTS, mixed mode, sharing), in Docker |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
| Redis | 8.12.2, in Docker |
| k6 | 2.4.0, in Docker |
| Docker | 12 processors and 7.4 GB for all containers |
