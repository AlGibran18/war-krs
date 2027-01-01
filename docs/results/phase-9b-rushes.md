# Three engines: 100 rushes each, with and without double clicks

Written by `./gradlew rushReport -Pruns=100`. Every run is in [phase-9b-rushes.json](phase-9b-rushes.json).

The question is which mistakes of the naive engine a unique index stops. The engine in the middle runs the code of the naive one, on tables with a unique index for the active courses of a student.

Each run had 1000 simulated students, up to 200 of them at the same time. All engines got the same requests for seeds 1 to 100, and their order turned around with every seed. A seed repeats the requests, not their exact timing.

## With double clicks

20% of the attempts are double clicks: the same request twice at the same moment.

| Result | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| Runs with a violation | 100 | 99 | 0 |
| Runs with a section over capacity | 99 | 93 | 0 |
| Runs with more different students than seats in a section | 2 | 93 | 0 |
| Sections over capacity, all runs | 463 | 225 | 0 |
| Enrollments over capacity, all runs | 580 | 279 | 0 |
| Sections with more different students than seats, all runs | 2 | 225 | 0 |
| Different students over capacity, all runs | 2 | 279 | 0 |
| Most enrollments in a section of 40 seats | 44 | 45 | 40 |
| Most different students in a section of 40 seats | 41 | 45 | 40 |
| Double clicks with two different answers | 31685 | 32847 | 0 |
| Requests | 479726 | 479726 | 479726 |
| Accepted enrollments | 178845 | 163628 | 163117 |
| `BUSY` answers | 36 | 45 | 109 |
| Runs with a `BUSY` answer | 11 | 13 | 29 |
| Other server errors | 0 | 0 | 0 |

| Violations of a rule | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| BR-01 | 463 in 99 runs | 225 in 93 runs | 0 in 0 runs |
| BR-03 | 21083 in 100 runs | 0 in 0 runs | 0 in 0 runs |
| BR-04 | 1243 in 100 runs | 369 in 96 runs | 0 in 0 runs |
| BR-05 | 82 in 48 runs | 61 in 46 runs | 0 in 0 runs |
| BR-06 | 0 in 0 runs | 0 in 0 runs | 0 in 0 runs |
| seat counter | not used | not used | 0 in 0 runs |

| Answer | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| ACCEPTED | 178845 | 163628 | 195750 |
| BUSY | 36 | 45 | 109 |
| COURSE_ALREADY_TAKEN | 25043 | 48054 | 16058 |
| CREDIT_LIMIT_EXCEEDED | 19370 | 19040 | 19665 |
| SCHEDULE_CONFLICT | 12869 | 13310 | 12512 |
| SECTION_FULL | 243563 | 235649 | 235632 |

Only the safe engine stores its answers. A double click gets two different answers from the others even when nothing else happens at the same moment, so that row is a missing feature and not a race.

## Without double clicks

Every request is sent once.

| Result | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| Runs with a violation | 100 | 100 | 0 |
| Runs with a section over capacity | 95 | 95 | 0 |
| Runs with more different students than seats in a section | 92 | 95 | 0 |
| Sections over capacity, all runs | 240 | 244 | 0 |
| Enrollments over capacity, all runs | 325 | 305 | 0 |
| Sections with more different students than seats, all runs | 208 | 244 | 0 |
| Different students over capacity, all runs | 279 | 305 | 0 |
| Most enrollments in a section of 40 seats | 45 | 44 | 40 |
| Most different students in a section of 40 seats | 45 | 44 | 40 |
| Double clicks with two different answers | 0 | 0 | 0 |
| Requests | 400000 | 400000 | 400000 |
| Accepted enrollments | 163732 | 163643 | 163108 |
| `BUSY` answers | 11 | 56 | 66 |
| Runs with a `BUSY` answer | 4 | 4 | 22 |
| Other server errors | 0 | 0 | 0 |

| Violations of a rule | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| BR-01 | 240 in 95 runs | 244 in 95 runs | 0 in 0 runs |
| BR-03 | 157 in 76 runs | 0 in 0 runs | 0 in 0 runs |
| BR-04 | 449 in 98 runs | 418 in 95 runs | 0 in 0 runs |
| BR-05 | 58 in 45 runs | 63 in 47 runs | 0 in 0 runs |
| BR-06 | 0 in 0 runs | 0 in 0 runs | 0 in 0 runs |
| seat counter | not used | not used | 0 in 0 runs |

| Answer | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| ACCEPTED | 163732 | 163643 | 163108 |
| BUSY | 11 | 56 | 66 |
| COURSE_ALREADY_TAKEN | 13245 | 13415 | 13432 |
| CREDIT_LIMIT_EXCEEDED | 15873 | 15859 | 16391 |
| SCHEDULE_CONFLICT | 10324 | 10324 | 10400 |
| SECTION_FULL | 196815 | 196703 | 196603 |

## Limits of this measurement

- The load generator and the application shared one computer and one process. This report says nothing about speed.
- The rush contains no cancellations. Separate concurrent tests cover them.
- `BUSY` means that there was no definite answer, for example because of a time limit. It counts as a server error, and the simulated students do not repeat it.
- An accepted double click counts twice under ACCEPTED when the safe engine repeats its answer.
- One earlier run of each engine with seed 0 warmed up the application and is not counted. `BUSY` answers in it: Naive 131, Naive with a unique index 20, Safe 0.

## Environment

| | |
| --- | --- |
| Date | 2027-01-01T19:49:06.376657600Z |
| Commit | f1d2c52f35c194cb4bf83e779d24fd852e836a5c |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
| Clock of Docker | 0.02% too fast, compared with the computer during the whole measurement |
