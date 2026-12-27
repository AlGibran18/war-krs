# Both engines: 100 runs each

Written by `./gradlew rushReport -Pruns=100`. Every run is in [phase-3b-engines.json](phase-3b-engines.json).

**The safe engine had a violation in 0 of 100 runs. The naive engine exceeded the capacity in 100 of 100 runs**, with up to 44 students in 40 seats.

Each run had 1000 simulated students, up to 200 of them at the same time. Both engines got the same requests for seeds 1 to 100 and took turns in going first. A seed repeats the requests, not their exact timing.

| | Naive | Safe |
| --- | ---: | ---: |
| Runs with a violation | 100 | 0 |
| Runs over capacity | 100 | 0 |
| Seats over capacity, all runs | 569 | 0 |
| Double clicks with two different answers | 31608 | 0 |
| Requests | 479726 | 479726 |
| Accepted enrollments | 179141 | 163153 |
| `BUSY` answers | 0 | 8 |
| Runs with a `BUSY` answer | 0 | 2 |
| Other server errors | 0 | 0 |

## Violations

| Rule | Naive | Safe |
| --- | ---: | ---: |
| BR-01 | 459 in 100 runs | 0 in 0 runs |
| BR-03 | 21649 in 100 runs | 0 in 0 runs |
| BR-04 | 1286 in 100 runs | 0 in 0 runs |
| BR-05 | 80 in 46 runs | 0 in 0 runs |
| BR-06 | 0 in 0 runs | 0 in 0 runs |
| seat counter | not used | 0 in 0 runs |

## Answers

| Answer | Naive | Safe |
| --- | ---: | ---: |
| ACCEPTED | 179141 | 195794 |
| BUSY | 0 | 8 |
| COURSE_ALREADY_TAKEN | 24762 | 16126 |
| CREDIT_LIMIT_EXCEEDED | 19395 | 19658 |
| SCHEDULE_CONFLICT | 12552 | 12522 |
| SECTION_FULL | 243876 | 235618 |

An accepted double click counts twice under ACCEPTED when the safe engine repeats its answer.

## Limits of this measurement

- The load generator and the application shared one computer and one process. This report says nothing about speed.
- The rush contains no cancellations. Separate concurrent tests cover them.
- `BUSY` means that a time limit was reached and nothing was recorded. It counts as a server error, and the simulated students do not repeat it.
- One earlier run of each engine with seed 0 warmed up the application and is not counted. It had 3 `BUSY` answers with the naive engine and 0 with the safe engine.

## Environment

| | |
| --- | --- |
| Date | 2026-12-27T18:32:54.187377300Z |
| Commit | 65a5d8a4bddc936e38c30e916cfb6937abef3b66 |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
