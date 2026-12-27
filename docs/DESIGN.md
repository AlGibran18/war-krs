# Technical design

This document explains how the application will work. The business rules (BR) and targets are in the [PRD](PRD.md). If the two disagree, stop and ask the owner.

The SQL strategy is tested in the [prototype](../prototype/README.md). The Spring Boot application, the permit, and the load figures are not proven yet.

## Main decisions

| Decision | Reason | Rejected alternative |
| --- | --- | --- |
| Lock the student row first | Credits and schedules span several rows, so no single constraint can protect them | No lock: credits and schedules were violated in 20 of 20 prototype runs |
| Take a seat with one conditional `UPDATE` | The check and the change are one step | `SELECT FOR UPDATE` on the section: holds the busiest lock longer |
| `READ COMMITTED` isolation | After waiting for the lock, the next statement sees the latest committed data | `SERIALIZABLE`: also correct, but failed transactions must be retried during the rush |
| Database constraints as a second guard | A bug in the application still cannot exceed the capacity | Trusting the application alone |
| No seat counter in Redis | Two sources of truth can disagree after a failure | `DECR` in Redis, then a copy to PostgreSQL |
| `JdbcTemplate`, not JPA | The order of the SQL statements is the core of the project and must be visible | JPA: the flush order is hidden |
| One Spring Boot application | The hard part is the data, not the service boundaries | Microservices |

## Architecture

```mermaid
flowchart TD
    K[k6: simulated students] -->|1. join the queue| Q
    K -->|2. enroll with a permit| E
    subgraph APP[Spring Boot application]
        Q[Queue module<br/>order, admission, signed permits]
        E[Enrollment module<br/>naive or safe engine]
        R[Run module<br/>seed data, status, report]
        M[Metrics]
    end
    Q --> RD[(Redis<br/>queue only)]
    E -->|3. one transaction| PG[(PostgreSQL<br/>seats and decisions)]
    R --> PG
    C[Checker] -->|counts violations| PG
    P[Prometheus and Grafana] --> M
```

The queue module and the enrollment module share only the signed permit. Losing Redis therefore cannot change a recorded seat.

### Fair comparison

Both engines use the same seed data, the same rush, the same queue settings, the same API, and the same computer. Only the enrollment logic and the database guards differ. Nothing may be added to the naive engine to make it fail, such as a sleep.

## Database

The database has three schemas:

| Schema | Content |
| --- | --- |
| `safe` | The tables below |
| `naive` | The same tables without `capacity_guard`, `one_active_course`, and `idempotent_requests`. `enrolled_count` stays 0 and is not used |
| `control` | `runs`: engine, seed, number of students, status, start and end time, and the report as JSON |

Creating a run empties the schema of its engine and fills it from the seed. Only one run can be active at a time. Old reports stay in `control.runs`.

This schema ran on PostgreSQL 16 in the prototype:

```sql
CREATE TABLE terms (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name        text NOT NULL,
  opens_at    timestamptz NOT NULL,
  closes_at   timestamptz NOT NULL,
  max_credits smallint NOT NULL DEFAULT 24 CHECK (max_credits > 0),
  CHECK (closes_at > opens_at)
);

CREATE TABLE students (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_number text NOT NULL UNIQUE,
  name           text NOT NULL
);

CREATE TABLE courses (
  id      bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  code    text NOT NULL UNIQUE,
  name    text NOT NULL,
  credits smallint NOT NULL CHECK (credits BETWEEN 1 AND 6)
);

CREATE TABLE sections (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  term_id        bigint NOT NULL REFERENCES terms,
  course_id      bigint NOT NULL REFERENCES courses,
  name           text NOT NULL,
  capacity       integer NOT NULL CHECK (capacity > 0),
  enrolled_count integer NOT NULL DEFAULT 0,
  CONSTRAINT capacity_guard CHECK (enrolled_count BETWEEN 0 AND capacity),
  UNIQUE (term_id, course_id, name),
  UNIQUE (id, term_id, course_id)
);

CREATE TABLE section_meetings (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  section_id  bigint NOT NULL REFERENCES sections,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  starts_at   time NOT NULL,
  ends_at     time NOT NULL,
  CHECK (ends_at > starts_at)
);
CREATE INDEX ON section_meetings (section_id);

CREATE TABLE enrollments (
  id           bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_id   bigint NOT NULL REFERENCES students,
  section_id   bigint NOT NULL,
  term_id      bigint NOT NULL,
  course_id    bigint NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT clock_timestamp(),
  cancelled_at timestamptz,
  FOREIGN KEY (section_id, term_id, course_id)
    REFERENCES sections (id, term_id, course_id)
);
CREATE UNIQUE INDEX one_active_course
  ON enrollments (student_id, term_id, course_id)
  WHERE cancelled_at IS NULL;
CREATE INDEX active_enrollments_by_section
  ON enrollments (section_id) WHERE cancelled_at IS NULL;

CREATE TABLE idempotent_requests (
  student_id      bigint NOT NULL REFERENCES students,
  idempotency_key uuid NOT NULL,
  fingerprint     text NOT NULL,
  http_status     smallint NOT NULL,
  response        jsonb NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (student_id, idempotency_key)
);
```

- **`enrolled_count` is stored, not calculated.** The conditional update needs one row to lock. The checker proves that the counter equals the number of active enrollments.
- **A cancellation fills `cancelled_at`.** The history stays, and the partial unique index lets the student take the course again.
- **`course_id` is copied to `enrollments`.** The unique index needs it. The combined foreign key keeps the copy equal to the section's course.

## Safe engine

Every transaction locks the student first and then at most one section. This fixed order prevents deadlocks between enrollments.

### Enroll

Check the permit's signature and its run before the transaction. Then, in one transaction:

1. Lock the student row. Other requests of the same student wait here.
2. Look up the idempotency key. Same request: return the stored answer. Different request: `KEY_REUSED`.
3. Check the permit's expiry, then the term, with the database clock.
4. Check the course, the credits, and the schedule, in this order. The first violation is the answer.
5. Take a seat with the conditional update. No row changed: `SECTION_FULL`.
6. Insert the enrollment.
7. Store the answer in `idempotent_requests` and commit. Send the response only after the commit.

```sql
-- step 1
SELECT id FROM students WHERE id = :student FOR UPDATE;

-- step 4, schedule: one row means a conflict
SELECT 1
FROM enrollments e
JOIN section_meetings a ON a.section_id = e.section_id
JOIN section_meetings b ON b.section_id = :section
                       AND b.day_of_week = a.day_of_week
                       AND a.starts_at < b.ends_at
                       AND b.starts_at < a.ends_at
WHERE e.student_id = :student AND e.term_id = :term
  AND e.cancelled_at IS NULL
LIMIT 1;

-- step 5
UPDATE sections SET enrolled_count = enrolled_count + 1
WHERE id = :section AND enrolled_count < capacity
RETURNING id;
```

The seat comes last so that the popular row is locked as briefly as possible. When a section is full, the update matches no row, so later refusals do not wait for its lock.

### Cancel

Lock the student and check the permit and the term. Give the seat back only if the first statement changed a row:

```sql
UPDATE enrollments SET cancelled_at = clock_timestamp()
WHERE id = :enrollment AND student_id = :student
  AND cancelled_at IS NULL
RETURNING section_id;

UPDATE sections SET enrolled_count = enrolled_count - 1 WHERE id = :section;
```

If no row changed, look the enrollment up. An enrollment of this student that is already cancelled is a success (BR-10). Anything else is `NOT_FOUND`.

### Stored answers

Every decision is stored, also a refusal, except `PERMIT_INVALID`, `KEY_REUSED`, and `BUSY`. After getting a new permit, a student may send the same key again. To try again after `SECTION_FULL`, the student needs a new key.

### Limits

Starting values: 20 database connections, 2 seconds to get a connection, `lock_timeout` 2 seconds, and `statement_timeout` 3 seconds. A request over a limit gets `BUSY` and can safely be repeated with the same key. Tune the values after the first load test, and record why.

### Common mistakes

- **Do not throw an exception for a refusal inside the transaction.** Spring would roll back, and the stored answer would be lost. Return a result type instead.
- **Do not send the response inside the transaction.** The commit can still fail.
- **Do not combine the student lock with the next read in one statement.** The read must start after the lock is held to see the latest data.
- **Use `clock_timestamp()`, not `now()`.** `now()` is the start of the transaction, which can be before a long wait.
- **Do not continue after a constraint error.** PostgreSQL has already ended the transaction. Roll back, log it as a bug, and answer with an error.
- **Compare stored answers as JSON, not as text.** `jsonb` does not keep the order of keys.

## Naive engine

The naive engine uses the pattern that many tutorials show: count the active enrollments, compare them with the capacity, and insert. It checks the same rules in the same order, in a normal transaction, but takes no locks and ignores the idempotency key.

A cancellation only fills `cancelled_at`.

## Queue and permit

The queue limits how many students enroll at the same time. Correct seats do not depend on it.

| Redis key | Type | Content |
| --- | --- | --- |
| `krs:{run}:waiting` | Sorted set | Students, ordered by arrival number |
| `krs:{run}:arrivals` | Counter | The last arrival number |
| `krs:{run}:active` | Sorted set | Admitted students, with the expiry time of their permit |

1. A student joins. Joining again does not change the position.
2. Every 100 ms, the application removes expired permits and admits the next students, up to 200 active students.
3. The student asks for the status, at most once per second. An admitted student gets a permit that is valid for 2 minutes.
4. After finishing, the student leaves, and the place goes to the next student.

Steps 1 and 2 are one Lua script each, so two application instances cannot admit too many students.

```lua
-- join.lua
-- KEYS: 1 waiting, 2 arrival counter, 3 active
-- ARGV: 1 student id
-- Returns -1 when the student is already admitted, else the 1-based position.
if redis.call('ZSCORE', KEYS[3], ARGV[1]) then return -1 end
if not redis.call('ZSCORE', KEYS[1], ARGV[1]) then
  redis.call('ZADD', KEYS[1], redis.call('INCR', KEYS[2]), ARGV[1])
end
return redis.call('ZRANK', KEYS[1], ARGV[1]) + 1
```

```lua
-- admit.lua
-- KEYS: 1 waiting, 2 active
-- ARGV: 1 maximum active students, 2 permit lifetime in ms
-- Returns the admitted students as a flat list: id, arrival number, id, arrival number, ...
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now)
local free = tonumber(ARGV[1]) - redis.call('ZCARD', KEYS[2])
if free <= 0 then return {} end
local admitted = redis.call('ZPOPMIN', KEYS[1], free)
for i = 1, #admitted, 2 do
  redis.call('ZADD', KEYS[2], now + tonumber(ARGV[2]), admitted[i])
end
return admitted
```

The permit contains the run, the student, and the expiry time, signed with HMAC-SHA256. The expiry comes from `krs:{run}:active`, so asking twice gives the same permit. The enrollment module checks it without Redis. The student's identity always comes from the permit, never from the request body.

The signing secret comes from an environment variable. The application refuses to start without it.

## API

All paths start with `/api/v1`. The engine is chosen when a run is created, and both engines have the same API.

| Method and path | Purpose | Success |
| --- | --- | --- |
| `POST /runs` | Create a run: engine, seed, number of students | 201 |
| `GET /runs/{run}` | Status of a run | 200 |
| `POST /runs/{run}/finish` | Close the term, run the checker, and save the report | 200 |
| `GET /runs/{run}/report` | Violations and results | 200 |
| `GET /runs/{run}/sections` | Sections with schedule and free seats | 200 |
| `POST /runs/{run}/queue` | Join the queue | 202 |
| `GET /runs/{run}/queue/{student}` | Position, or the permit after admission | 200 |
| `DELETE /runs/{run}/queue/{student}` | Leave and free the place | 204 |
| `POST /runs/{run}/enrollments` | Enroll | 201 |
| `DELETE /runs/{run}/enrollments/{enrollment}` | Cancel | 200 |

Enrolling needs a permit and an idempotency key. Cancelling needs only a permit.

```http
POST /api/v1/runs/7/enrollments
X-Queue-Permit: <permit>
Idempotency-Key: 6f1c2a9e-3b0d-4c5e-9a57-2f8f4f0f7d11
Content-Type: application/json

{ "sectionId": 12 }
```

A refusal uses Problem Details (RFC 9457) with an extra `code`:

```json
{
  "title": "Section is full",
  "status": 409,
  "detail": "Section 12 has reached its capacity.",
  "code": "SECTION_FULL"
}
```

| Code | HTTP | What the student does |
| --- | ---: | --- |
| `SECTION_FULL` | 409 | Choose another section, with a new key |
| `COURSE_ALREADY_TAKEN` | 409 | Nothing |
| `SCHEDULE_CONFLICT` | 409 | Choose another section |
| `RUN_ACTIVE` | 409 | Finish the active run first |
| `CREDIT_LIMIT_EXCEEDED` | 422 | Cancel another section first |
| `KEY_REUSED` | 422 | Use a new key |
| `INVALID_REQUEST` | 400 | Fix the request |
| `TERM_CLOSED` | 403 | Stop |
| `PERMIT_INVALID` | 403 | Join the queue again, then repeat with the same key |
| `NOT_FOUND` | 404 | Check the ID |
| `BUSY` | 503 | Wait for `Retry-After`, then repeat with the same key |

The API has no login, so it is for local use only. Docker Compose publishes ports on `127.0.0.1` only.

## When something stops

| Event | What the student sees | Data |
| --- | --- | --- |
| The application stops before the commit | Connection lost | Rolled back, no seat taken |
| The application stops after the commit, before the response | Connection lost. Repeating with the same key returns the original answer | Recorded once |
| PostgreSQL stops | `BUSY` until it is back | Every accepted enrollment is still there |
| Redis stops | The queue answers `BUSY`. Existing permits work until they expire | Seats are not affected |
| Redis returns empty | Join the queue again. The old order is lost | Seats are not affected |

The PostgreSQL promise needs `fsync = on` and `synchronous_commit = on`, the default values. Never turn them off to improve a latency figure.

Losing the queue order is an accepted weakness of version 1. The README must mention it.

## Tests

Integration tests use real PostgreSQL and Redis through Testcontainers, never an in-memory substitute. Each scenario must fail when its protection is removed.

| Rule | Scenario | Expected |
| --- | --- | --- |
| BR-01, BR-02 | 200 students enroll in a section of 40 at the same time | Exactly 40 accepted, 160 `SECTION_FULL` |
| BR-03 | One student enrolls in two sections of a course at the same time | Exactly one accepted |
| BR-04 | A student with 21 credits enrolls in two 3-credit sections at the same time | Exactly one accepted |
| BR-05 | Two overlapping sections at the same time. Then 08:00 to 09:40 and 09:40 to 11:20 | One accepted. Then both accepted |
| BR-06 | A request just before and one exactly at closing time | Accepted, then `TERM_CLOSED` |
| BR-07 | A permit that is expired, changed, or from another run | All `PERMIT_INVALID` |
| BR-08 | The same request 20 times at the same time | One enrollment, 20 equal answers |
| BR-09 | The same key for another section | `KEY_REUSED` |
| BR-10 | The same cancellation 20 times at the same time | One seat returned |

Concurrent tests start all threads together with a barrier. They must not depend on `sleep`.

### Checker

The checker reads the tables after a run and does not use the code of the enrollment module. It checks BR-01, BR-03, BR-04, BR-05, and BR-06, and for the safe engine also the seat counter. Each query must return no rows. For example:

```sql
-- BR-01: sections over capacity
SELECT s.id, s.capacity, count(*) AS enrolled
FROM sections s
JOIN enrollments e ON e.section_id = s.id AND e.cancelled_at IS NULL
GROUP BY s.id, s.capacity
HAVING count(*) > s.capacity;

-- safe engine: the counter differs from the enrollments
SELECT s.id, s.enrolled_count
FROM sections s
WHERE s.enrolled_count <> (SELECT count(*) FROM enrollments e
                           WHERE e.section_id = s.id AND e.cancelled_at IS NULL);
```

The client also logs every accepted answer. The test compares this log with the table, so lost enrollments are found too.

### Load test

k6 runs from its Docker image. One iteration is one student: join the queue, wait, try up to 4 sections, and leave. 10,000 students arrive within 60 seconds, and 60% of the attempts go to 5 popular sections. Some requests are sent twice with the same key.

The report contains:

- Enrollment latency (p50, p95, p99) and queue time, separately
- Accepted, refused by reason, and server errors
- Checker results
- Computer, versions, settings, seed, and commit
- CPU use of k6 and the application, and dropped k6 iterations

## Public replay

After a run, an export command reads `created_at`, `cancelled_at`, and the report, and writes one JSON file with the seats taken in each section over time. The page plays both files side by side. It is static, works without a server, and says that it is a recording of simulated students.

The file contains totals per section and time step, not one record per student, so it stays small.

## Code structure

```text
app/                    Spring Boot application, Kotlin
  src/main/kotlin/.../
    enrollment/         EnrollmentEngine, NaiveEngine, SafeEngine
    queue/              Lua scripts, admission, permits
    run/                seed data, run status, report
    checker/            violation queries
  src/main/resources/db/
    naive/  safe/  control/     Flyway migrations
load/                   k6 scripts
faults/                 scripts that stop components during a run
demo/                   static replay page
monitoring/             Prometheus and Grafana
docs/                   documents, and results/ for published reports
prototype/              the first evidence, not changed any more
compose.yaml
```

## Versions

Choose the versions in Phase 1 from the official documentation, not from memory, and pin them.

- Spring Boot: the latest stable 4.x. The 4.1 line was current when this was written, and it needs Java 17 or later
- Kotlin: the version that this Spring Boot release supports
- Java: an LTS release
- PostgreSQL: 16, because the prototype was measured on it
- Redis, k6, Prometheus, Grafana, Testcontainers: current stable releases
