# Load test: 10,000 students

Written by `./gradlew loadReport -Pruns=3`. Every number is in [phase-5b-load.json](phase-5b-load.json), and the seats over time are in [phase-5b-load-replay](phase-5b-load-replay).

**Safe engine: 0 violations. Naive engine: 1032 violations, and 25 students over capacity.** This page shows every run, not only the best one.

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
| Enrollment p50, ms | 5 | 4 | 5 | 8 | 7 | 11 |
| **Enrollment p95, ms** | 140 | 32 | 83 | 59 | 56 | 134 |
| Enrollment p99, ms | 456 | 123 | 397 | 207 | 283 | 500 |
| Slowest enrollment, ms | 1913 | 915 | 950 | 1112 | 926 | 955 |
| Queue time p50, s | 28.1 | 25.8 | 26.5 | 25.8 | 28.0 | 28.6 |
| Queue time p95, s | 53.6 | 50.2 | 51.3 | 51.8 | 50.6 | 53.2 |
| Longest queue time, s | 56.3 | 52.4 | 52.8 | 53.5 | 53.0 | 55.1 |
| Longest queue, students | 4751 | 4511 | 4555 | 4584 | 4618 | 4623 |

The latency is measured by k6, from sending a request to the end of its answer. A student first sees the permit about a second after joining, because students ask once per second.

## Correctness

| | Naive 1 | Naive 2 | Naive 3 | Safe 1 | Safe 2 | Safe 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Violations of BR-01 | 10 | 9 | 6 | 0 | 0 | 0 |
| Violations of BR-03 | 327 | 309 | 319 | 0 | 0 | 0 |
| Violations of BR-04 | 15 | 21 | 15 | 0 | 0 | 0 |
| Violations of BR-05 | 0 | 1 | 0 | 0 | 0 | 0 |
| Violations of BR-06 | 0 | 0 | 0 | 0 | 0 | 0 |
| Violations of seat counter | not used | not used | not used | 0 | 0 | 0 |
| Students over capacity | 10 | 9 | 6 | 0 | 0 | 0 |
| Accepted enrollments | 2010 | 2009 | 2006 | 2000 | 2000 | 2000 |
| **Accepted enrollments lost** | 0 | 0 | 0 | 0 | 0 | 0 |
| Enrollments that no student knows of | 0 | 0 | 0 | 0 | 0 | 0 |
| Double clicks with two different answers | 352 | 346 | 346 | 0 | 0 | 0 |

## Answers

| | Naive 1 | Naive 2 | Naive 3 | Safe 1 | Safe 2 | Safe 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `ACCEPTED` | 2010 | 2009 | 2006 | 2406 | 2402 | 2412 |
| `COURSE_ALREADY_TAKEN` | 176 | 196 | 160 | 186 | 190 | 167 |
| `CREDIT_LIMIT_EXCEEDED` | 666 | 699 | 902 | 662 | 723 | 923 |
| `SCHEDULE_CONFLICT` | 119 | 125 | 136 | 145 | 131 | 149 |
| `SECTION_FULL` | 44997 | 45032 | 44791 | 44569 | 44615 | 44344 |
| Errors while enrolling | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% |
| Requests to the queue | 272858 | 271988 | 269313 | 272005 | 271480 | 273253 |
| Errors of the queue | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% |

An error is `BUSY`, any other status 5xx, or no response. An accepted double click counts twice under `ACCEPTED` when the safe engine repeats its answer.

## Computer during the runs

| | Naive 1 | Naive 2 | Naive 3 | Safe 1 | Safe 2 | Safe 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Application, average and highest CPU | 288%, 523% | 284%, 453% | 296%, 488% | 292%, 497% | 286%, 480% | 309%, 499% |
| PostgreSQL, average and highest CPU | 79%, 132% | 82%, 121% | 88%, 126% | 99%, 144% | 98%, 178% | 107%, 226% |
| Redis, average and highest CPU | 24%, 43% | 24%, 40% | 25%, 43% | 25%, 41% | 25%, 40% | 27%, 46% |
| k6, average and highest CPU | 235%, 1010% | 221%, 689% | 219%, 973% | 215%, 695% | 230%, 1013% | 224%, 834% |
| Application, highest memory, MiB | 969 | 1085 | 1145 | 1023 | 1054 | 1202 |
| PostgreSQL, highest memory, MiB | 116 | 134 | 134 | 125 | 134 | 135 |
| Redis, highest memory, MiB | 12 | 15 | 15 | 13 | 15 | 15 |
| k6, highest memory, MiB | 3705 | 3525 | 3544 | 3628 | 3633 | 3525 |
| Students that k6 did not start | 0 | 0 | 0 | 0 | 0 | 0 |
| Arrival later than planned, p95 and highest, ms | 3258, 3366 | 3274, 3304 | 1716, 3304 | 1623, 3319 | 3276, 3292 | 3245, 3264 |
| Students who finished | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 |
| Highest number of students at the same time | 4946 | 4738 | 4833 | 4860 | 4829 | 4861 |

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
| Date | 2026-12-28T05:37:55.775333300Z |
| Commit | 7fd07da31e4f94974083e0ca274050ba9c299cd8 |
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
