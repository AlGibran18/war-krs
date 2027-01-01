# Load test: 10,000 students

Written by `./gradlew loadReport -Pruns=3`. Every number is in [phase-6a-curve.json](phase-6a-curve.json), and the seats over time are in [phase-6a-curve-replay](phase-6a-curve-replay).

**Safe engine: 0 violations. Naive engine: 1011 violations, and 29 students over capacity.** This page shows every run, not only the best one.

**Correction of 1 January 2027:** "students over capacity" on this page means enrollments over capacity. The naive engine saved some students twice in the same class. The numbers have not changed.

10,000 simulated students arrived within 60 seconds. Each one joined the queue, asked for the position once per second, tried to enroll 4 times with 500 ms between the steps, and left. Both engines got the same requests for each seed, with the same settings, and took turns in going first.

## Targets of the safe engine

| Target | Reached in |
| --- | --- |
| No violation | 3 of 3 runs |
| p95 of the enrollment latency below 500 ms, without queue time | 3 of 3 runs |
| Less than 0.1% server errors, including `BUSY` | 3 of 3 runs |

## Speed

| | Naive 1 | Naive 2 | Naive 3 | Safe 1 | Safe 2 | Safe 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Enrollment p50, ms | 6 | 6 | 4 | 9 | 8 | 8 |
| **Enrollment p95, ms** | 152 | 184 | 30 | 114 | 197 | 61 |
| Enrollment p99, ms | 1026 | 459 | 135 | 506 | 680 | 305 |
| Slowest enrollment, ms | 1936 | 2127 | 1019 | 999 | 2426 | 1963 |
| Queue time p50, s | 27.7 | 28.3 | 27.3 | 28.6 | 28.2 | 26.6 |
| Queue time p95, s | 57.0 | 53.4 | 50.7 | 53.5 | 56.7 | 53.8 |
| Longest queue time, s | 59.6 | 58.0 | 54.6 | 56.1 | 58.9 | 56.3 |
| Longest queue, students | 4890 | 4717 | 4491 | 4669 | 4743 | 4518 |

The latency is measured by k6, from sending a request to the end of its answer. A student first sees the permit about a second after joining, because students ask once per second.

## Correctness

| | Naive 1 | Naive 2 | Naive 3 | Safe 1 | Safe 2 | Safe 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Violations of BR-01 | 9 | 10 | 9 | 0 | 0 | 0 |
| Violations of BR-03 | 299 | 313 | 320 | 0 | 0 | 0 |
| Violations of BR-04 | 15 | 22 | 13 | 0 | 0 | 0 |
| Violations of BR-05 | 0 | 1 | 0 | 0 | 0 | 0 |
| Violations of BR-06 | 0 | 0 | 0 | 0 | 0 | 0 |
| Violations of seat counter | not used | not used | not used | 0 | 0 | 0 |
| Students over capacity | 9 | 11 | 9 | 0 | 0 | 0 |
| Accepted enrollments | 2009 | 2011 | 2009 | 2000 | 2000 | 2000 |
| **Accepted enrollments lost** | 0 | 0 | 0 | 0 | 0 | 0 |
| Enrollments that no student knows of | 0 | 0 | 0 | 0 | 0 | 0 |
| Double clicks with two different answers | 356 | 345 | 344 | 0 | 0 | 0 |

## Answers

| | Naive 1 | Naive 2 | Naive 3 | Safe 1 | Safe 2 | Safe 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `ACCEPTED` | 2009 | 2011 | 2009 | 2408 | 2400 | 2410 |
| `COURSE_ALREADY_TAKEN` | 202 | 194 | 157 | 186 | 190 | 172 |
| `CREDIT_LIMIT_EXCEEDED` | 665 | 698 | 897 | 662 | 723 | 920 |
| `SCHEDULE_CONFLICT` | 126 | 120 | 134 | 146 | 131 | 148 |
| `SECTION_FULL` | 44966 | 45038 | 44798 | 44566 | 44617 | 44345 |
| Errors while enrolling | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% |
| Requests to the queue | 276620 | 275105 | 272355 | 273660 | 278396 | 272804 |
| Errors of the queue | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% |

An error is `BUSY`, any other status 5xx, or no response. An accepted double click counts twice under `ACCEPTED` when the safe engine repeats its answer.

## Computer during the runs

| | Naive 1 | Naive 2 | Naive 3 | Safe 1 | Safe 2 | Safe 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Application, average and highest CPU | 310%, 611% | 306%, 532% | 275%, 494% | 297%, 488% | 280%, 523% | 276%, 470% |
| PostgreSQL, average and highest CPU | 83%, 127% | 92%, 123% | 82%, 110% | 101%, 174% | 96%, 151% | 94%, 137% |
| Redis, average and highest CPU | 24%, 40% | 27%, 48% | 25%, 44% | 25%, 42% | 23%, 40% | 24%, 42% |
| k6, average and highest CPU | 269%, 1131% | 273%, 846% | 234%, 1034% | 215%, 1031% | 241%, 1066% | 213%, 986% |
| Application, highest memory, MiB | 985 | 1107 | 1157 | 1025 | 1072 | 1207 |
| PostgreSQL, highest memory, MiB | 109 | 128 | 131 | 118 | 126 | 130 |
| Redis, highest memory, MiB | 10 | 10 | 10 | 10 | 10 | 10 |
| k6, highest memory, MiB | 3574 | 3503 | 3459 | 3454 | 3506 | 3609 |
| Students that k6 did not start | 0 | 0 | 0 | 0 | 0 | 0 |
| Arrival later than planned, p95 and highest, ms | 3517, 4570 | 3613, 3646 | 3594, 3608 | 3607, 3674 | 1812, 3642 | 2553, 2581 |
| Students who finished | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 |
| Highest number of students at the same time | 5124 | 4900 | 4745 | 4917 | 4974 | 4742 |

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
| Date | 2026-12-28T06:52:12.413269800Z |
| Commit | 7344458439e7077605c7cab2497cb71d3c4a9c3c |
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
