# Queue: 20 kills of Redis

Written by `./gradlew queueReport -Pkills=20`. Every kill is in [phase-5a-queue.json](phase-5a-queue.json).

**0 violations, 0 lost enrollments, and 0 of 20 kills led to a problem.**

Each kill hit a rush of 1000 simulated students on the safe engine. Up to 500 of them were there at the same time, for 200 places. Every student joined the queue, asked once per second, thought for 500 ms before each attempt to enroll, and left. Redis stayed away for 2 seconds and came back empty.

| All 20 kills together | |
| --- | ---: |
| Accepted enrollments | 32618 |
| **Accepted enrollments lost** | **0** |
| **Violations** | **0** |
| Definite answers that changed | 0 |
| Requests without a decision at the end | 0 |
| Enrollments that no student knows of | 0 |
| Valid permits that were refused, and other unexpected refusals | 0 |
| Server errors while enrolling, other than `BUSY` | 0 |
| `BUSY` answers while enrolling | 0 |

| Per kill | |
| --- | ---: |
| Accepted answers before the kill | 101 to 995 |
| Accepted answers while Redis was away | 41 to 332 |
| Students who had to wait in the queue | 1000 to 1000 |
| Students who lost their position and joined again | 300 to 387 |
| `BUSY` answers of the queue | 1274 to 1662 |
| Requests to the queue without any response | 0 to 78 |
| Seconds until the queue worked, from the start of Redis | 0.5 to 1.0 |

The 500 students arrive at the same moment, and the computer can refuse some of these connections. A student without a response from the queue tries again after a second. An attempt to enroll without a response counts as a server error.

## Limits of this measurement

- Redis was killed, not frozen. A Redis that accepts commands but never answers was not tested.
- After Redis came back empty, more than 200 students could hold a permit. How many was not measured.
- One application instance. A separate test checks the limit of the queue with two.
- The students, the application, PostgreSQL, and Redis shared one computer.

## Environment

| | |
| --- | --- |
| Date | 2026-12-28T01:49:17.492375Z |
| Commit | eb0d7382fcf68742630bf6e2179d5f166308a3ef |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
| Redis | 8.12.2, in Docker |
