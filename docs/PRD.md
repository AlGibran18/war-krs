# Product requirements

## Problem

When course registration opens, thousands of students want the same seats in the same second. Many requests can read the same free seat before any of them is saved. A section of 40 can then accept 43 students, and a repeated click can be recorded twice.

## Goals

1. Show this failure for real, then fix it with evidence that anyone can reproduce.
2. Explain the problem and the solution to a non-specialist within one minute.
3. Show individual backend engineering skill in the owner's portfolio.

There is no deadline. Quality matters more than speed.

## Users

| User | Need |
| --- | --- |
| Demo visitor, for example a recruiter | Understand the problem and the result without an account or installation |
| Developer reading the repository | Run the tests again and get the same conclusion |
| Simulated student | Get a definite answer: accepted, or refused with a reason |

All students are simulated. All data is fictional.

## Business rules

The safe engine must satisfy every rule, and every rule needs an automated test.

| ID | Rule | Refusal code |
| --- | --- | --- |
| BR-01 | Active enrollments never exceed a section's capacity | `SECTION_FULL` |
| BR-02 | A full section refuses at once. There is no waiting list | `SECTION_FULL` |
| BR-03 | A student has at most one active section of the same course | `COURSE_ALREADY_TAKEN` |
| BR-04 | A student has at most 24 credits | `CREDIT_LIMIT_EXCEEDED` |
| BR-05 | Meetings must not overlap. A meeting that ends at 09:40 does not overlap one that starts at 09:40 | `SCHEDULE_CONFLICT` |
| BR-06 | Enrolling and cancelling are possible only while the term is open: from `opens_at`, and before `closes_at`. The time of the decision counts, not the time of the commit | `TERM_CLOSED` |
| BR-07 | A request needs a valid queue permit | `PERMIT_INVALID` |
| BR-08 | A decided request that is repeated with the same key gets the same answer and creates nothing new | The first answer |
| BR-09 | The same key cannot be used for a different request | `KEY_REUSED` |
| BR-10 | A cancellation returns exactly one seat, however often it is sent | None: the repeat succeeds without a change, also after the term has closed |

BR-03 to BR-05 also hold when one student sends different requests at the same time.

## Features

| ID | Feature | Priority |
| --- | --- | --- |
| F-01 | List sections with schedule, credits, and free seats | Must |
| F-02 | Enroll in a section and cancel | Must |
| F-03 | Choose the naive or the safe engine for a run. Since version 1.2.0 also the naive one with a unique index, for a comparison | Must |
| F-04 | Virtual queue with a position and a time-limited permit | Must |
| F-05 | Generate the rush from a seed, so that the same requests can be sent again | Must |
| F-06 | A checker that counts the violations of each rule after a run | Must |
| F-07 | Public replay: both engines side by side, from a real recorded run of 10,000 students | Must |
| F-08 | Small live run on a local installation | Could |
| F-09 | Dashboard with latency, queue length, and refusal reasons | Must |

A seed repeats the requests, not the exact timing. Two runs with the same seed can accept different students.

## Targets

Correctness comes first. Speed is judged only after it is proven.

| Measure | Target | Method |
| --- | --- | --- |
| Safe engine: runs with a violation | 0 of 100 | Checker (F-06) |
| Naive engine: runs over capacity | At least 90 of 100 | Same rush, same checker |
| Accepted enrollments lost after a crash | 0 | Kill the application and PostgreSQL during runs |
| Enrollment latency, p95, without queue time | Below 500 ms | k6, 10,000 students arriving within 60 seconds |
| Server errors in the normal load test, including `BUSY` | Below 0.1% | k6 |
| Repeating the full load test | One command | Tried on another computer or in CI |

The latency and error targets are first estimates, not measurements. A target may change only with the owner's approval, and the README must state the reason. Every report names the computer that was used.

## Out of scope for version 1

- Accounts, login, and an admin panel
- A mobile application
- Waiting lists, prerequisites, advisor approval, and payments
- Microservices
- A connection to a real university, or the use of a real university's name, logo, or data

New ideas go to [IDEAS.md](IDEAS.md) and are considered after version 1.0.0.

## Constraints

- **Budget:** zero. No service that needs a payment card.
- **Public demo:** a static page on GitHub Pages that replays recorded runs. A free server could not carry 10,000 live students, and the replay is always available.
- **Honesty:** every published number comes from a saved report. The demo says that the students are simulated and that the page is a recording.

## Risks

| Risk | Response |
| --- | --- |
| The naive engine looks deliberately broken | Use the common read-then-save pattern, with the same data, rush, queue settings, and computer |
| The load generator is the bottleneck | Record its CPU use and dropped iterations in every report |
| The laptop cannot hold 10,000 students | Report the largest size that was really reached, and do not extrapolate |
| The queue hides the overload from users | Report queue time next to enrollment latency |
| The scope grows | Send new ideas to `IDEAS.md` |
