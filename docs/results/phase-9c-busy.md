# Causes of `BUSY`: 100 rushes each for three engines, with and without double clicks

Written by `./gradlew rushReport -Pruns=100`. Every run is in [phase-9c-busy.json](phase-9c-busy.json).

The question is which limit the requests reach that get `BUSY`, and what PostgreSQL does at that moment. The engine in the middle runs the code of the naive one, on tables with a unique index for the active courses of a student.

Each run had 1000 simulated students, up to 200 of them at the same time. All engines got the same requests for seeds 1 to 100, and their order turned around with every seed. A seed repeats the requests, not their exact timing.

## Causes

All rushes together. `BUSY` means that there was no definite answer.

| Cause | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| `NO_CONNECTION` | 4 | 14 | 38 |
| `LOCK_TIMEOUT` | 0 | 0 | 0 |
| `STATEMENT_TIMEOUT` | 0 | 0 | 0 |
| `CONNECTION_LOST` | 0 | 0 | 0 |
| `REDIS` | 0 | 0 | 0 |
| Slowest answer without a `BUSY` in the run | 2042 ms | 1906 ms | 1950 ms |

Average number of the 20 connections in each state, during all rushes, and only while a request waited that got `BUSY`:

| State of the connection | Naive, all | Naive, `BUSY` | Naive with a unique index, all | Naive with a unique index, `BUSY` | Safe, all | Safe, `BUSY` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| idle in transaction | 15.6 | 16.1 | 15.6 | 15.5 | 14.1 | 13.9 |
| running | 0.8 | 0.6 | 0.8 | 0.7 | 0.7 | 0.6 |
| LWLock WALWrite | 0.4 | 0.6 | 0.3 | 0.7 | 0.9 | 1.1 |
| IO WALSync | 0.4 | 0.5 | 0.4 | 0.5 | 0.6 | 0.7 |
| Lock transactionid | 0.0 | 0.0 | 0.1 | 0.1 | 1.4 | 1.6 |
| Client ClientRead | 0.2 | 0.1 | 0.2 | 0.2 | 0.2 | 0.2 |
| Lock tuple | 0.0 | 0.0 | 0.0 | 0.0 | 0.1 | 0.1 |
| idle in transaction (aborted) | 0.0 | 0.0 | 0.1 | 0.1 | 0.0 | 0.0 |

## With double clicks

20% of the attempts are double clicks: the same request twice at the same moment.

| Result | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| Runs with a violation | 100 | 100 | 0 |
| Runs with a section over capacity | 100 | 94 | 0 |
| Runs with more different students than seats in a section | 3 | 94 | 0 |
| Sections over capacity, all runs | 481 | 202 | 0 |
| Enrollments over capacity, all runs | 599 | 249 | 0 |
| Sections with more different students than seats, all runs | 3 | 202 | 0 |
| Different students over capacity, all runs | 3 | 249 | 0 |
| Most enrollments in a section of 40 seats | 44 | 43 | 40 |
| Most different students in a section of 40 seats | 41 | 43 | 40 |
| Double clicks with two different answers | 31632 | 32772 | 0 |
| Requests | 479726 | 479726 | 479726 |
| Accepted enrollments | 178936 | 163589 | 163134 |
| `BUSY` answers | 1 | 13 | 33 |
| Runs with a `BUSY` answer | 1 | 3 | 9 |
| Other server errors | 0 | 0 | 0 |

| Violations of a rule | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| BR-01 | 481 in 100 runs | 202 in 94 runs | 0 in 0 runs |
| BR-03 | 21262 in 100 runs | 0 in 0 runs | 0 in 0 runs |
| BR-04 | 1258 in 100 runs | 395 in 99 runs | 0 in 0 runs |
| BR-05 | 83 in 45 runs | 60 in 43 runs | 0 in 0 runs |
| BR-06 | 0 in 0 runs | 0 in 0 runs | 0 in 0 runs |
| seat counter | not used | not used | 0 in 0 runs |

| Answer | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| ACCEPTED | 178936 | 163589 | 195765 |
| BUSY | 1 | 13 | 33 |
| COURSE_ALREADY_TAKEN | 25018 | 48138 | 16140 |
| CREDIT_LIMIT_EXCEEDED | 19461 | 19048 | 19670 |
| SCHEDULE_CONFLICT | 12681 | 13095 | 12512 |
| SECTION_FULL | 243629 | 235843 | 235606 |

Only the safe engine stores its answers. A double click gets two different answers from the others even when nothing else happens at the same moment, so that row is a missing feature and not a race.

## Without double clicks

Every request is sent once.

| Result | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| Runs with a violation | 100 | 100 | 0 |
| Runs with a section over capacity | 94 | 94 | 0 |
| Runs with more different students than seats in a section | 91 | 94 | 0 |
| Sections over capacity, all runs | 219 | 243 | 0 |
| Enrollments over capacity, all runs | 287 | 316 | 0 |
| Sections with more different students than seats, all runs | 194 | 243 | 0 |
| Different students over capacity, all runs | 254 | 316 | 0 |
| Most enrollments in a section of 40 seats | 44 | 45 | 40 |
| Most different students in a section of 40 seats | 44 | 45 | 40 |
| Double clicks with two different answers | 0 | 0 | 0 |
| Requests | 400000 | 400000 | 400000 |
| Accepted enrollments | 163692 | 163672 | 163137 |
| `BUSY` answers | 3 | 1 | 5 |
| Runs with a `BUSY` answer | 2 | 1 | 2 |
| Other server errors | 0 | 0 | 0 |

| Violations of a rule | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| BR-01 | 219 in 94 runs | 243 in 94 runs | 0 in 0 runs |
| BR-03 | 154 in 76 runs | 0 in 0 runs | 0 in 0 runs |
| BR-04 | 459 in 99 runs | 404 in 98 runs | 0 in 0 runs |
| BR-05 | 65 in 50 runs | 60 in 46 runs | 0 in 0 runs |
| BR-06 | 0 in 0 runs | 0 in 0 runs | 0 in 0 runs |
| seat counter | not used | not used | 0 in 0 runs |

| Answer | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| ACCEPTED | 163692 | 163672 | 163137 |
| BUSY | 3 | 1 | 5 |
| COURSE_ALREADY_TAKEN | 13279 | 13466 | 13461 |
| CREDIT_LIMIT_EXCEEDED | 15870 | 15822 | 16396 |
| SCHEDULE_CONFLICT | 10332 | 10320 | 10419 |
| SECTION_FULL | 196824 | 196719 | 196582 |

## Limits of this measurement

- The load generator and the application shared one computer and one process. This report says nothing about speed.
- The rush contains no cancellations. Separate concurrent tests cover them.
- `BUSY` means that there was no definite answer, for example because of a time limit. It counts as a server error, and the simulated students do not repeat it.
- An accepted double click counts twice under ACCEPTED when the safe engine repeats its answer.
- During every run, one more connection asked PostgreSQL ten times per second what the others were waiting for. The measurement of Phase 9B had none.
- Before the first seed, each engine ran seed 0 to warm up the application, here 1 time(s). These runs are not counted. `BUSY` answers in them: Naive 18, Naive with a unique index 1, Safe 0.

## Environment

| | |
| --- | --- |
| Date | 2027-01-02T04:38:08.926831400Z |
| Commit | db717eca9f5945be043825732b8ebacf6a71b8fc |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
| Clock of Docker | 0.01% too fast, compared with the computer during the whole measurement |
