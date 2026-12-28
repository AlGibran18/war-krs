# Crashes: 20 kills of each component

Written by `./gradlew crashReport -Pkills=20`. Every kill is in [phase-4-crashes.json](phase-4-crashes.json).

**0 accepted enrollments were lost, and 0 of 40 crashes led to a problem.**

Each kill hit a rush of 1000 simulated students, up to 200 at the same time, on the safe engine. The component was started again at once, and the rush went on. While the application was down, the students waited. Then their answers were compared with the table, every request was sent once more with the same key, and the run was finished.

| | Application | PostgreSQL |
| --- | ---: | ---: |
| Kills | 20 | 20 |
| Kills that hit requests on their way | 20 | 20 |
| **Accepted enrollments lost** | **0** | **0** |
| Violations after the restart | 0 | 0 |
| Violations after repeating every request | 0 | 0 |
| Definite answers that changed | 0 | 0 |
| Requests without a decision at the end | 0 | 0 |
| Enrollments that no student knows of at the end | 0 | 0 |
| Server errors other than `BUSY` | 0 | 0 |

## The crashes

| | Application | PostgreSQL |
| --- | ---: | ---: |
| Accepted answers before the kill, per kill | 75 to 1502 | 57 to 1486 |
| Enrollments accepted before repeating, all kills | 31390 | 32009 |
| Requests on their way without a definite answer, all kills | 4792 | 2335 |
| Committed, but the student got no answer, all kills | 20 | 3 |
| Kills with such an enrollment | 12 | 2 |
| Seconds until the application was ready again | 6.1 to 6.6 | 2.2 to 3.9 |
| `BUSY` answers | 23 | 2395 |
| Requests without any response, during the rush | 4796 | 0 |
| Requests without any response, while repeating | 0 | 0 |

A request that was committed without an answer is the hard case: the student cannot know the result. Repeating it with the same key returned the enrollment that already existed.

## Limits of this measurement

- Only processes were killed. The operating system kept running and still wrote its cached data to the disk. This report therefore proves nothing about a power failure or a broken disk.
- The students, the application, and PostgreSQL shared one computer.
- The rush contains no cancellations, and no kill happened while a run was created or finished.
- Redis was not running. It is tested in Phase 5A.

## Environment

| | |
| --- | --- |
| Date | 2026-12-27T23:21:47.704312300Z |
| Commit | bebaa2b785aca45e80a01bf8584ebcfdf5cbc3a6 |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
