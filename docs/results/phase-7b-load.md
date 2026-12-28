# Load test: 10,000 students

Written by `./gradlew loadReport -Pruns=6`. Every number is in [phase-7b-load.json](phase-7b-load.json), and the seats over time are in [phase-7b-load-replay](phase-7b-load-replay).

**Safe engine: 0 violations. Naive engine: 2094 violations, and 53 enrollments over capacity.** This page shows every run, not only the best one.

10,000 simulated students arrived within 60 seconds. Each one joined the queue, asked for the position once per second, tried to enroll 4 times with 500 ms between the steps, and left. Both engines got the same requests for each seed, with the same settings, and took turns in going first.

## Targets of the safe engine

| Target | Reached in |
| --- | --- |
| No violation | 6 of 6 runs |
| p95 of the enrollment latency below 500 ms, without queue time | 6 of 6 runs |
| Less than 0.1% server errors, including `BUSY` | 6 of 6 runs |

## Speed

| | Naive 1 | Naive 2 | Naive 3 | Naive 4 | Naive 5 | Naive 6 | Safe 1 | Safe 2 | Safe 3 | Safe 4 | Safe 5 | Safe 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Enrollment p50, ms | 6 | 5 | 4 | 4 | 4 | 4 | 11 | 9 | 7 | 7 | 7 | 7 |
| **Enrollment p95, ms** | 162 | 66 | 27 | 32 | 27 | 31 | 214 | 113 | 78 | 82 | 53 | 47 |
| Enrollment p99, ms | 463 | 211 | 178 | 119 | 184 | 120 | 456 | 325 | 252 | 394 | 195 | 192 |
| Slowest enrollment, ms | 1405 | 439 | 485 | 304 | 477 | 313 | 866 | 655 | 431 | 676 | 652 | 311 |
| Queue time p50, s | 28.3 | 25.9 | 25.3 | 25.3 | 25.1 | 25.4 | 28.9 | 26.2 | 26.0 | 26.0 | 25.7 | 25.4 |
| Queue time p95, s | 51.4 | 48.4 | 48.2 | 48.1 | 48.6 | 48.1 | 53.3 | 50.0 | 48.6 | 49.4 | 48.8 | 48.4 |
| Longest queue time, s | 54.1 | 51.4 | 51.2 | 51.0 | 51.5 | 51.2 | 55.6 | 52.9 | 51.6 | 52.4 | 51.8 | 51.5 |
| Longest queue, students | 4721 | 4529 | 4513 | 4527 | 4520 | 4478 | 4810 | 4574 | 4618 | 4535 | 4490 | 4541 |

The latency is measured by k6, from sending a request to the end of its answer. A student first sees the permit about a second after joining, because students ask once per second.

## Correctness

| | Naive 1 | Naive 2 | Naive 3 | Naive 4 | Naive 5 | Naive 6 | Safe 1 | Safe 2 | Safe 3 | Safe 4 | Safe 5 | Safe 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Violations of BR-01 | 7 | 9 | 6 | 7 | 9 | 13 | 0 | 0 | 0 | 0 | 0 | 0 |
| Violations of BR-03 | 287 | 313 | 330 | 330 | 326 | 354 | 0 | 0 | 0 | 0 | 0 | 0 |
| Violations of BR-04 | 16 | 22 | 13 | 18 | 11 | 21 | 0 | 0 | 0 | 0 | 0 | 0 |
| Violations of BR-05 | 0 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Violations of BR-06 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Violations of seat counter | not used | not used | not used | not used | not used | not used | 0 | 0 | 0 | 0 | 0 | 0 |
| Seats | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 |
| Enrollments in these seats | 2007 | 2010 | 2006 | 2008 | 2009 | 2013 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 |
| The same, but each student counts once per section | 1720 | 1697 | 1674 | 1679 | 1682 | 1658 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 |
| Sections over capacity | 7 | 9 | 6 | 7 | 9 | 13 | 0 | 0 | 0 | 0 | 0 | 0 |
| Enrollments over capacity | 7 | 10 | 6 | 8 | 9 | 13 | 0 | 0 | 0 | 0 | 0 | 0 |
| Sections with more different students than seats | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Different students over capacity | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Accepted enrollments | 2007 | 2010 | 2006 | 2008 | 2009 | 2013 | 2000 | 2000 | 2000 | 2000 | 2000 | 2000 |
| **Accepted enrollments lost** | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Enrollments that no student knows of | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Double clicks with two different answers | 361 | 343 | 343 | 339 | 338 | 380 | 0 | 0 | 0 | 0 | 0 | 0 |

The checker counts enrollments, because each of them takes a seat. A student who was saved twice in a section has two enrollments. The naive engine stores no answers, so a double click gets two different answers even when nothing happens at the same moment.

## Answers

| | Naive 1 | Naive 2 | Naive 3 | Naive 4 | Naive 5 | Naive 6 | Safe 1 | Safe 2 | Safe 3 | Safe 4 | Safe 5 | Safe 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `ACCEPTED` | 2007 | 2010 | 2006 | 2008 | 2009 | 2013 | 2410 | 2401 | 2412 | 2404 | 2399 | 2452 |
| `COURSE_ALREADY_TAKEN` | 215 | 197 | 150 | 168 | 166 | 172 | 182 | 190 | 171 | 203 | 190 | 186 |
| `CREDIT_LIMIT_EXCEEDED` | 665 | 698 | 898 | 712 | 1288 | 756 | 662 | 723 | 921 | 750 | 1300 | 779 |
| `SCHEDULE_CONFLICT` | 132 | 118 | 125 | 122 | 122 | 142 | 145 | 131 | 146 | 146 | 145 | 151 |
| `SECTION_FULL` | 44949 | 45038 | 44816 | 44940 | 44456 | 44968 | 44569 | 44616 | 44345 | 44447 | 44007 | 44483 |
| Errors while enrolling | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% |
| Requests to the queue | 274798 | 271463 | 271303 | 272348 | 272417 | 272124 | 282424 | 272738 | 271775 | 272219 | 272329 | 272094 |
| Errors of the queue | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% | 0.000% |

An error is `BUSY`, any other status 5xx, or no response. An accepted double click counts twice under `ACCEPTED` when the safe engine repeats its answer.

## Computer during the runs

| | Naive 1 | Naive 2 | Naive 3 | Naive 4 | Naive 5 | Naive 6 | Safe 1 | Safe 2 | Safe 3 | Safe 4 | Safe 5 | Safe 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Application, average and highest CPU | 291%, 481% | 268%, 471% | 261%, 445% | 250%, 483% | 262%, 447% | 252%, 409% | 282%, 525% | 271%, 445% | 267%, 430% | 266%, 500% | 261%, 429% | 267%, 427% |
| PostgreSQL, average and highest CPU | 83%, 117% | 78%, 144% | 74%, 97% | 74%, 101% | 76%, 100% | 76%, 126% | 97%, 157% | 95%, 134% | 91%, 147% | 93%, 188% | 89%, 176% | 92%, 132% |
| Redis, average and highest CPU | 24%, 42% | 22%, 39% | 22%, 38% | 22%, 43% | 23%, 42% | 22%, 37% | 23%, 44% | 23%, 41% | 23%, 38% | 23%, 39% | 23%, 37% | 23%, 38% |
| k6, average and highest CPU | 250%, 898% | 241%, 875% | 221%, 962% | 215%, 813% | 222%, 955% | 223%, 769% | 251%, 911% | 251%, 923% | 221%, 918% | 230%, 971% | 220%, 769% | 208%, 970% |
| Application, highest memory, MiB | 974 | 1140 | 1174 | 1094 | 1119 | 1213 | 1026 | 1102 | 1222 | 1190 | 1143 | 1177 |
| PostgreSQL, highest memory, MiB | 107 | 137 | 131 | 135 | 137 | 132 | 121 | 134 | 134 | 135 | 135 | 139 |
| Redis, highest memory, MiB | 9 | 19 | 18 | 18 | 18 | 17 | 16 | 18 | 18 | 19 | 18 | 18 |
| k6, highest memory, MiB | 3607 | 3631 | 3655 | 3748 | 3716 | 3631 | 3536 | 3846 | 3740 | 3659 | 3883 | 3716 |
| Students that k6 did not start | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Arrival later than planned, p95 and highest, ms | 8, 365 | 2, 364 | 1, 163 | 1, 183 | 0, 172 | 2, 225 | 17, 1034 | 2, 278 | 1, 180 | 1, 197 | 0, 193 | 0, 205 |
| Students who finished | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 | 10000 |
| Highest number of students at the same time | 4983 | 4745 | 4716 | 4756 | 4747 | 4743 | 5056 | 4821 | 4875 | 4755 | 4732 | 4751 |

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
| Date | 2026-12-28T16:34:32.357871800Z |
| Commit | 528f086d98dfb3a0f5e6ebe1d3321bcd74307a88 |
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
| Clock of Docker | 0.01% too fast, compared with the computer during the whole measurement |
