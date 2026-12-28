# Audit before version 1.0.0

Written by hand on 28 December 2026. The audited code is commit `ab24b05` on `main`, cloned from GitHub into an empty folder. The computer is the laptop of the other reports.

## The README from a clean clone

| Step | Result |
| --- | --- |
| `./gradlew check`, started with Java 17 | 104 tests, 0 failed, 0 skipped |
| `docker compose up --build --wait` with a new `.env` | Healthy |
| Create a run, join the queue, get a permit, enroll | Enrollment accepted |
| The same request again | The same enrollment |
| Finish the run | 0 violations |
| Monitoring profile | Prometheus reads the application, and Grafana shows the dashboard |
| Build and test the demo page | Passed |
| The four measurement commands with small numbers | All four finished, and the safe engine had 0 violations |

The full measurements were not repeated, because the engines have not changed since their reports. Grafana needs a few seconds after the start, and the README now says so.

## Numbers

A test compares every result in both README files with the saved reports. To test this test, each of the 160 numbers in the results was changed once. It found all 160 changes.

It also found a mistake: the longest time in the queue of the first safe run is 53.46 seconds. The README said 54, because the number had been rounded twice. It is 53 now.

## Secrets

Gitleaks 8.30.1 searched all branches of the public repository and marked 2 places. Both are the example of an `Idempotency-Key` in the README and in the design, which is not a secret.

## Known security holes

The names and versions of all libraries were compared with the [OSV database](https://osv.dev). As a control, an old version of Log4j with known holes was sent along and found.

| Libraries | Checked | With a known hole |
| --- | ---: | ---: |
| Application | 101 | 0 |
| Tests | 143 | 0 |
| Build tools | 70 | 1 |

The one finding is `commons-lang3` 3.16.0 (CVE-2025-48924, moderate). The Gradle plugin of Spring Boot brings it for building images, which this project does not do with the plugin. It is not part of the application.

Trivy 0.77.0 scanned the operating system packages of the images:

| Image | Critical | High | High or critical, with a fix |
| --- | ---: | ---: | ---: |
| Application, on Eclipse Temurin 25 | 0 | 2 | 2 |
| `postgres:16.16` | 1 | 85 | 0 |
| `redis:8.12.2` | 0 | 52 | 0 |

- The numbers count packages, so one hole can appear several times.
- **Application:** both findings are CVE-2026-150246 in `login` and `passwd`. Ubuntu has a fix, but the newest Temurin image of this Java version does not contain it yet. The hole needs a user inside the container and the program AccountsService, which the image does not have. The application runs without root rights.
- **PostgreSQL and Redis:** these are the official images. Debian had no fix for any finding on the day of the scan.
- All ports are published on `127.0.0.1` only, so nobody outside the computer reaches these services.

## Second review

A review in a fresh session on the same day found problems that this audit had missed:

- The README and the page call the rows of the naive engine students. 2,010 enrollments belong to at most 1,683 pairs of a student and a course. The test of the numbers could not find this, because the numbers themselves are right.
- A clock that is set back can refuse students wrongly or report wrong violations.
- Five guards could be removed without a failing test.
- Two numbers of the README could be changed without a failing test, because the test did not cover the text of the picture and did not connect numbers with their sentences.

Phases 7A and 7B of the [roadmap](../ROADMAP.md) correct them.

## Not checked

- Another computer than this laptop and the one of GitHub Actions.
- The images of Prometheus, Grafana, and k6, which are only used for measuring.
- An audit by another person.
