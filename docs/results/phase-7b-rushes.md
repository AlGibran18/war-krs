# Both engines: 100 rushes each, with and without double clicks

Written by `./gradlew rushReport -Pruns=100`. Every run is in [phase-7b-rushes.json](phase-7b-rushes.json).

**The safe engine had a violation in 0 of 200 runs. The naive engine had sections with more enrollments than seats in 99 of 100 runs, and in 97 of 100 runs without double clicks.**

Each run had 1000 simulated students, up to 200 of them at the same time. Both engines got the same requests for seeds 1 to 100 and took turns in going first. A seed repeats the requests, not their exact timing.

Normally, 20% of the attempts are double clicks: the same request twice at the same moment. The naive engine often saves both, so one student takes two seats of a section. Without double clicks, every request is sent once, and the naive engine shows how many **different** students it puts in a section.

|  | Naive | Safe | Naive, no double clicks | Safe, no double clicks |
| --- | ---: | ---: | ---: | ---: |
| Runs with a violation | 100 | 0 | 100 | 0 |
| Runs with a section over capacity | 99 | 0 | 97 | 0 |
| Runs with more different students than seats in a section | 4 | 0 | 96 | 0 |
| Sections over capacity, all runs | 486 | 0 | 243 | 0 |
| Enrollments over capacity, all runs | 614 | 0 | 293 | 0 |
| Sections with more different students than seats, all runs | 4 | 0 | 211 | 0 |
| Different students over capacity, all runs | 7 | 0 | 252 | 0 |
| Most enrollments in a section of 40 seats | 45 | 40 | 44 | 40 |
| Most different students in a section of 40 seats | 42 | 40 | 44 | 40 |
| Double clicks with two different answers | 31593 | 0 | 0 | 0 |
| Requests | 479726 | 479726 | 400000 | 400000 |
| Accepted enrollments | 179353 | 163134 | 163715 | 163147 |
| `BUSY` answers | 0 | 1 | 0 | 0 |
| Runs with a `BUSY` answer | 0 | 1 | 0 | 0 |
| Other server errors | 0 | 0 | 0 | 0 |

The naive engine stores no answers. A double click gets two different answers from it even when nothing happens at the same moment, so that row is a missing feature and not a race.

## Violations

| Rule | Naive | Safe | Naive, no double clicks | Safe, no double clicks |
| --- | ---: | ---: | ---: | ---: |
| BR-01 | 486 in 99 runs | 0 in 0 runs | 243 in 97 runs | 0 in 0 runs |
| BR-03 | 21803 in 100 runs | 0 in 0 runs | 153 in 75 runs | 0 in 0 runs |
| BR-04 | 1300 in 100 runs | 0 in 0 runs | 460 in 99 runs | 0 in 0 runs |
| BR-05 | 78 in 46 runs | 0 in 0 runs | 76 in 56 runs | 0 in 0 runs |
| BR-06 | 0 in 0 runs | 0 in 0 runs | 0 in 0 runs | 0 in 0 runs |
| seat counter | not used | 0 in 0 runs | not used | 0 in 0 runs |

The naive schema has no unique index against repeated courses (BR-03). Many tutorials leave it out, and with it PostgreSQL would stop the second enrollment with an error.

## Answers

| Answer | Naive | Safe | Naive, no double clicks | Safe, no double clicks |
| --- | ---: | ---: | ---: | ---: |
| ACCEPTED | 179353 | 195777 | 163715 | 163147 |
| BUSY | 0 | 1 | 0 | 0 |
| COURSE_ALREADY_TAKEN | 24570 | 16126 | 13292 | 13424 |
| CREDIT_LIMIT_EXCEEDED | 19389 | 19675 | 15845 | 16409 |
| SCHEDULE_CONFLICT | 12582 | 12500 | 10317 | 10424 |
| SECTION_FULL | 243832 | 235647 | 196831 | 196596 |

An accepted double click counts twice under ACCEPTED when the safe engine repeats its answer.

## Limits of this measurement

- The load generator and the application shared one computer and one process. This report says nothing about speed.
- The rush contains no cancellations. Separate concurrent tests cover them.
- `BUSY` means that there was no definite answer, for example because of a time limit. It counts as a server error, and the simulated students do not repeat it.
- One earlier run of each engine with seed 0 warmed up the application and is not counted. It had 56 `BUSY` answers with the naive engine and 1 with the safe engine.

## Environment

| | |
| --- | --- |
| Date | 2026-12-28T17:01:04.422778400Z |
| Commit | 528f086d98dfb3a0f5e6ebe1d3321bcd74307a88 |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
| Clock of Docker | 0.01% too fast, compared with the computer during the whole measurement |
