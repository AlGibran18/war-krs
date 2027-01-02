# Technical design

This document explains how the application will work. The business rules (BR) and targets are in the [PRD](PRD.md). If the two disagree, stop and ask the owner.

The SQL strategy is tested in the [prototype](../prototype/README.md). The tests of the application cover the permit and the rules under concurrent requests. The load test measured both engines with 10,000 students.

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

### A third engine for one question

`naive_unique` answers whether a unique index would be enough. It runs the code of the naive engine, and the only difference in the database is the unique index `one_active_course`. When PostgreSQL refuses a row because of this index, the transaction is rolled back, and the answer is `COURSE_ALREADY_TAKEN`. Every other database error stays an error. It has no locks, no stored answers, and no seat counter.

The [measurement](results/phase-9b-rushes.md) of 100 rushes with double clicks and 100 without shows that the index stops every violation of BR-03 and no other rule completely: BR-01, BR-04, and BR-05 are still broken. The index compares the rows of one student for one course. The seats of a class, the credits, and the schedule depend on several rows together. This engine was not part of the load tests and the crash tests, and the public replay does not show it.

## Database

The database has four schemas:

| Schema | Content |
| --- | --- |
| `safe` | The tables below |
| `naive` | The same tables without `capacity_guard`, `one_active_course`, and `idempotent_requests`. `enrolled_count` stays 0 and is not used. A plain index on the columns of `one_active_course` keeps student lookups as fast as in `safe` |
| `naive_unique` | The tables of `naive`, but the index on the columns of `one_active_course` is unique, as in `safe` |
| `control` | `runs`: engine, seed, number of students, status, start and end time, and the report as JSON |

Creating a run empties the schema of its engine and fills it from the seed. Only one run can be active at a time. Old reports stay in `control.runs`, but the enrollments of the previous run are gone, so the replay data is exported before the next run starts.

Finishing a run closes the term, refuses new requests, waits until every request in progress has ended, and only then runs the checker. Otherwise a late commit could be missing from the report. The application does this with a lock in its own memory, so it works for one application instance only.

### A clock that is set back

Computers correct their clock, and it can go back while a run is active. On the laptop of the reports, the clock of Docker went back by about 0.7 seconds several times per minute.

- **Opening:** the term of a run opens one minute before the run is created. Otherwise the first students could get `TERM_CLOSED`, and the stored answer would repeat this for every later attempt with the same key.
- **Closing:** finishing a run closes the term just after its last decision, even when the clock shows an earlier time. The scheduled closing never moves to a later time, so the checker still finds a decision after it.
- **Not solved:** when the clock goes back exactly at a scheduled opening or closing, the term closes or opens again for that moment. The order of the queue does not use the clock. The expiry of a permit does, but 2 minutes are far more than such a correction.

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
3. Check the permit's expiry, then load the section and check the term, with the database clock. Keep the time that was read: it is the decision time. No such section: `NOT_FOUND`.
4. Check the course, the credits, and the schedule, in this order. The first violation is the answer.
5. Take a seat with the conditional update. No row changed: `SECTION_FULL`.
6. Insert the enrollment, with the decision time as `created_at`.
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

The term is judged at the decision time (BR-06). A request that was checked while the term was open may wait for the seat and commit just after closing. It is valid, and without the stored decision time the checker would report it as a violation.

### Cancel

In one transaction:

1. Lock the student row.
2. Check the permit's expiry.
3. Look the enrollment up. If it does not belong to this student, the answer is `NOT_FOUND`. If it is already cancelled, the answer is a success, also after the term has closed (BR-10).
4. Check the term.
5. Cancel, and give the seat back only if the first statement changed a row:

```sql
UPDATE enrollments SET cancelled_at = :decision_time
WHERE id = :enrollment AND student_id = :student
  AND cancelled_at IS NULL
RETURNING section_id;

UPDATE sections SET enrolled_count = enrolled_count - 1 WHERE id = :section;
```

The decision time is the time that was read in step 4, as for an enrollment. A repeat returns the time of the first cancellation.

### Stored answers

Every decision is stored, also a refusal, except `PERMIT_INVALID`, `KEY_REUSED`, `NOT_FOUND`, and `BUSY`. After getting a new permit, a student may send the same key again. To try again after a stored refusal, the student needs a new key.

A stored answer is repeated as long as the run is active, also after the term has closed. A finished run answers `TERM_CLOSED` to everything, because the next run empties the tables.

### Limits

Starting values: 20 database connections, 2 seconds to get a connection, `lock_timeout` 2 seconds, and `statement_timeout` 3 seconds. A request over a limit gets `BUSY`. Both engines have the same limits. The lock and statement limits are set for each enrollment or cancellation and end with its transaction, because creating and checking a run may take longer. The load test with 10,000 students reached none of these limits, so they stayed as they are.

The smaller rushes do reach one of them, because there 200 students share the 20 connections without a queue and on the computer that also plays the students. The [measurement](results/phase-9c-busy.md) of 600 rushes had 56 `BUSY` answers among 2,639,178 requests, and every one came from the 2 seconds for a connection. What is known about them:

- They come with slow rushes. 17 of the 18 rushes with a `BUSY` belong to the slowest quarter of their engine.
- The first rush after a start had some in all six [trials](results/phase-9c-warmup.md).
- On average, 14 to 16 of the 20 connections were inside a transaction and waited for the next command of the application. At most 3 waited for a lock or the disk.
- They do not come with the checkpoints of PostgreSQL. Of the 116 rushes during a checkpoint, 3 had a `BUSY`, and of the other 484, 15 had one.
- The safe engine has more of them than the others. Its rushes also take longer, because its transactions wait for locks and store the answer.

The limit is not raised, because the requests would only wait longer. The 323 `BUSY` answers of Phase 9B were not recorded with a cause.

Phase 9C took the shared computer for the likely reason why the next command comes so late. A [measurement](results/phase-9d-pool.md) with the application in three places shows that this was mostly wrong:

- **The way to PostgreSQL costs the most.** The safe engine sends ten commands for a full section and eleven for an accepted enrollment, with the commit, and waits for each answer. From Windows into Docker Desktop, an empty `SELECT 1` took 2.5 ms during a rush. Ten of them are 25 ms, and the average transaction took 29.7 ms.
- **The students in the same process cost little.** A process of its own did not make the rushes faster: compared for the same seeds, the safe engine was faster 4 times and slower 4 times.
- **Next to PostgreSQL, everything is faster.** In a container, the average transaction took 16.5 ms and the rushes were 46% faster, with the same 20 connections. The application then also runs on Linux, so the way is not the only difference.

The pool stays at 20 connections. With 80, the rushes on Windows were 31% and 21% faster, and this fulfils the rule that was written down before the measurement: at least 10% faster for 7 of 8 seeds, in both places on Windows. The rule did not ask for the place that counts most. In Docker, where Docker Compose runs the application, 80 connections were faster for 4 of 8 seeds and slower for the other 4. There, more connections mostly move the wait: with 80, the average wait for a connection fell from 129.7 to 65.3 ms, but the average transaction grew from 16.5 to 57.3 ms. The safe engine broke no rule with 20, 40, or 80 connections.

A shorter transaction would help more than a larger pool, for example with fewer commands. This is an [idea](IDEAS.md), and not planned.

`lock_timeout` counts again for every lock. Behind other waiting requests, a statement first waits for its turn and then for the row, and can reach `statement_timeout` although it only waited for locks. So `STATEMENT_TIMEOUT` does not prove a slow statement. A test shows this case.

The web server accepts 20,000 connections. Every student keeps a connection open, also after leaving, and sends a double click over a second one. With the default of 8,192, the rush filled the server, and later students waited outside of it: one enrollment took 55 seconds, although most were fast. The reports [before](results/phase-5b-before.md) and [after](results/phase-5b-load.md) the change show it. The average and p95 hardly notice such a problem, so the reports also show the slowest request.

Requests that arrive faster than the server accepts them wait in the operating system. Windows keeps at most 200 of them and refuses the rest, whatever the application asks for. Linux lets them wait. This explains the refused connections of Phase 5A, when 500 students arrived at the same moment on Windows. The reports of Phases 7B, 9B, 9C, and 9D have some, too, but only in the first rush after a start: 2, 173, 56, and 1,505. The students then open all their connections at once, and use them again in the rushes that count. In a trial, 400 connections at once were refused in part with `accept-count` at 100 and also at 1,000.

The web server keeps its 200 threads. While thousands of students ask for their position, all of them can be in use, and enrollments wait, too. Virtual threads would remove this limit, but in a trial with 10,000 students they made the enrollments much slower, so they are not used.

`BUSY` means that there is no definite answer yet. It does not promise that nothing was recorded: when the connection to PostgreSQL breaks during the commit, the application cannot know whether the commit succeeded. The student repeats the request with the same key. If the enrollment exists, the stored answer comes back, and otherwise the request is decided now. The naive engine stores no answers, so its student may be told that the course is already taken.

### Common mistakes

- **Do not throw an exception for a refusal inside the transaction.** Spring would roll back, and the stored answer would be lost. Return a result type instead.
- **Do not send the response inside the transaction.** The commit can still fail.
- **Do not combine the student lock with the next read in one statement.** The read must start after the lock is held to see the latest data.
- **Use `clock_timestamp()`, not `now()`.** `now()` is the start of the transaction, which can be before a long wait.
- **Do not continue after a constraint error.** PostgreSQL has already ended the transaction. Roll back, log it as a bug, and answer with an error.
- **Compare stored answers as JSON, not as text.** `jsonb` does not keep the order of keys.

## Naive engine

The naive engine counts the active enrollments, compares them with the capacity, and inserts. Every step is correct for one request at a time. It checks the same rules in the same order, in a normal transaction, but takes no locks and ignores the idempotency key.

A cancellation only fills `cancelled_at`.

## Queue and permit

The queue limits how many students hold a permit at the same time. Correct seats do not depend on it.

| Redis key | Type | Content |
| --- | --- | --- |
| `krs:{run}:waiting` | Sorted set | Students, ordered by arrival number |
| `krs:{run}:arrivals` | Counter | The last arrival number |
| `krs:{run}:active` | Sorted set | Admitted students, with the expiry time of their permit |

1. A student joins. Joining again does not change the position.
2. Every 100 ms, the application removes expired permits and admits the next students, up to 200 active students.
3. The student asks for the status, at most once per second. An admitted student gets a permit that is valid for 2 minutes.
4. After finishing, the student leaves, and the place goes to the next student.

Each step is one Lua script, so two application instances cannot admit too many students, and nobody is admitted while leaving. The scripts use the clock of Redis, because the clocks of two computers can differ.

A permit that has expired counts as gone at once, although it is removed only at the next admission. A student who joins again in between starts at the end of the queue.

Only the students of the run can join. A student who is not in the queue, for example after Redis came back empty, gets `NOT_IN_QUEUE`. A waiting student gets the position and `Retry-After: 1`. The application does not refuse students who ask more often.

Creating and finishing a run removes its three keys. If Redis is away at that moment, the run is created or finished anyway. Leftover keys do no harm, because the next run has another number.

```lua
-- join.lua
-- KEYS: 1 waiting, 2 arrival counter, 3 active
-- ARGV: 1 student id
-- Returns { position, permit expiry in ms }. An admitted student has position 0, a waiting one expiry 0.
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local expiry = tonumber(redis.call('ZSCORE', KEYS[3], ARGV[1]) or 0)
if expiry > now then return { 0, expiry } end
-- The permit has just expired and was not removed yet, so the student starts again at the end.
redis.call('ZREM', KEYS[3], ARGV[1])
if not redis.call('ZSCORE', KEYS[1], ARGV[1]) then
  redis.call('ZADD', KEYS[1], redis.call('INCR', KEYS[2]), ARGV[1])
end
return { redis.call('ZRANK', KEYS[1], ARGV[1]) + 1, 0 }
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

A permit stays valid until it expires, also after the student has left the queue. A student who leaves and keeps using the permit, or an empty Redis, can therefore bring more than 200 students into enrollment for up to 2 minutes. Seats are not affected. This is an accepted weakness of version 1, and the README must mention it.

The token has the form `run.student.expiry.signature`. The signing secret comes from the environment variable `KRS_PERMIT_SECRET`, which Docker Compose reads from the file `.env`. The application refuses to start without it, and no default is published, because a public secret would let anybody sign permits.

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
| `CREDIT_LIMIT_EXCEEDED` | 422 | Cancel another section first, then use a new key |
| `KEY_REUSED` | 422 | Use a new key |
| `INVALID_REQUEST` | 400 | Fix the request |
| `TERM_CLOSED` | 403 | Stop |
| `PERMIT_INVALID` | 403 | Join the queue again, then repeat with the same key |
| `NOT_IN_QUEUE` | 404 | Join the queue again |
| `NOT_FOUND` | 404 | Check the ID |
| `BUSY` | 503 | Wait for `Retry-After`, then repeat, with the same key if the request has one |

The API has no login, so it is for local use only. Docker Compose publishes ports on `127.0.0.1` only.

## When something stops

| Event | What the student sees | Data |
| --- | --- | --- |
| The application stops before the commit | Connection lost | Rolled back, no seat taken |
| The application stops after the commit, before the response | Connection lost. Repeating with the same key returns the original answer | Recorded once |
| PostgreSQL stops | `BUSY` until it is back. Repeating with the same key gives the definite answer | Every accepted enrollment is still there. A request that got `BUSY` may be recorded, too |
| Redis stops | The queue answers `BUSY`. Existing permits work until they expire. The application stays ready | Seats are not affected |
| Redis returns empty | Join the queue again. The old order is lost | Seats are not affected |

The PostgreSQL promise needs `fsync = on` and `synchronous_commit = on`, the default values. Never turn them off to improve a latency figure.

Connecting to a missing Redis, or waiting for a frozen one, takes seconds. If requests waited that long, they could use up all threads of the application, and enrollments would stop, too. Therefore only the admission waits. It runs every 100 ms, and while its last attempt has failed, every request to the queue gets `BUSY` at once. When Redis is killed, the requests notice the closed connection themselves. When it freezes, the first requests wait for up to 2 seconds, the command timeout.

The application tries to reconnect every 200 ms. An application that starts without Redis tries every 100 ms, but each attempt can take several seconds.

Phase 5A tests the last two rows. `./gradlew queueReport -Pkills=20` sends rushes in which every student goes through the queue, and kills Redis in the middle of each one. Tests in `./gradlew check` do the same with single requests, freeze Redis, and finish and create a run without it.

Phase 4 tests this table for the application and PostgreSQL. `./gradlew crashReport -Pkills=20` runs the packaged application in a process of its own and PostgreSQL in a throwaway container. For each kill it starts a rush, kills one of them after a number of accepted answers that comes from the seed, and starts it again. It compares the answers of the students with the table, repeats every request with the same key, compares again, and finishes the run. A process is killed, not the computer, so a power failure is not tested: the operating system still writes its cached data to the disk.

Three failures are too short to hit by chance, so `./gradlew check` creates them exactly: a response that is lost after the commit, a database connection that is lost before the commit, and one that is lost after the commit but before the application knows. For the last one, PostgreSQL waits for a standby that does not exist, after it has committed on its own disk.

A run that is created or finished during a crash is not tested. The application might then have to be started again before the next run.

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
| Queue | 50 students join 4 times each at the same time | One position per student, in the order of arrival |
| Queue | Two application instances admit 1,000 students at the same time | Never more than 200 active |
| Queue | A student disappears | The next student gets the place after the permit expires |

Concurrent tests start all threads together with a barrier, or hold a row lock until every request waits for a lock. They must not depend on `sleep`.

Phase 3A removed the protections one at a time:

| Removed | Result |
| --- | --- |
| Student lock | Both requests are accepted in the tests of BR-04 and BR-05. In the test of BR-03, the unique index stops the second one with an error |
| Seat condition | `capacity_guard` stops the 41st student with an error |
| Seat condition and `capacity_guard` | 200 students are accepted for 40 seats |

Phase 3B did the same:

| Removed | Result |
| --- | --- |
| Lookup of the stored answer | 19 of 20 equal requests get an error, because the key already exists |
| Storing the answer in the same transaction | A failure in between leaves an enrollment without an answer |
| Comparing the request of a key | A key works for another section |
| Check for an earlier cancellation | Every repeat gets another time, and a repeat after the closing is refused |
| The same check and the condition `cancelled_at IS NULL` | Two seats are returned for one cancellation, and then `capacity_guard` stops the rest with an error |
| Time limits | A request waits as long as the lock is held |

Phase 4 broke copies of the application for the crash tests:

| Changed | Result |
| --- | --- |
| Lost connections are not recognised | The three tests that end a database connection get error 500 |
| The response is sent before the commit | 4 of 5 kills of PostgreSQL lose an accepted enrollment, but 5 kills of the application lose none, because the gap is so short. With 20 ms between the response and the commit, both kills of each component lose some |
| Lookup and storing of the answer removed | The crash report finds more than a thousand changed answers per kill |

Phase 5A did it for the queue:

| Removed | Result |
| --- | --- |
| Admission as one script | Two instances admit up to 467 students for 200 places |
| Check for an earlier position | Joining again moves the student to the end |
| Check of the expiry when joining | A student with an expired permit counts as admitted, but gets no permit |
| Removal of expired permits | The place of a student who disappears never becomes free |
| Freeing the place when a student leaves | The place stays taken until the permit expires |
| Refusing requests on a closed connection | Three requests to the queue take 6 seconds |
| Letting only the admission wait for Redis | Five requests take 10 seconds while Redis is frozen |
| Recognising a lost Redis | Error 500 instead of `BUSY` |
| Finishing a run without Redis | The run cannot be finished |
| Short pause between attempts to reconnect | No test fails, because Redis is away only briefly in the tests |

Phase 7A did it for guards that no test had covered, and for the clock:

| Changed | Result |
| --- | --- |
| `capacity_guard` or the unique index removed | The table accepts a 41st student, or a course twice. The engine tests cannot see this, because the engine refuses first |
| No limit for locks | The limit for statements ends the wait instead, a second later |
| Leaving the queue in two steps, in the wrong order | A student who has left is admitted |
| Day of the week ignored | Classes on different days count as overlapping, in the engine and in the checker |
| Term opens when the run is created | A clock that goes back refuses the first students |
| Term closes at the time of the clock | A clock that goes back makes accepted enrollments and cancellations late |
| Closing may move the schedule | The checker misses an enrollment after the scheduled closing |

Phase 8E did it for guards that the review of 29 December 2026 found without a test. Each of these changes makes at least one test fail:

| Changed | Test that fails |
| --- | --- |
| Cancelled classes count for the credits | Rules of both engines: a cancellation frees the credits |
| Cancelled classes count for the schedule | Rules of both engines: a cancellation frees the time |
| A cancellation is accepted before the opening | Rules of both engines |
| A term closes one moment too late, for an enrollment or a cancellation | `TermLimitTest`, both engines |
| A term opens one moment too late | `TermLimitTest`, both engines |
| The checker ignores a cancellation before the opening | `ViolationCheckerTest` |
| The checker counts cancelled enrollments for the credits or the schedule | `ViolationCheckerTest` |
| No primary key for the stored answers, no index for a single active run, or no combined foreign key | `SecondGuardTest`. The engine tests cannot see this |

Phase 9B did it for the engine with the unique index. Each of these changes makes at least one test fail:

| Changed | Test that fails |
| --- | --- |
| The index is not unique | `NaiveUniqueEngineTest` and `SchemaTest` |
| The violation of the index is not turned into an answer | `NaiveUniqueEngineTest` |
| Every duplicate key is answered as `COURSE_ALREADY_TAKEN` | `NaiveUniqueEngineTest`, with a second unique index |

Phase 9C did it for the causes of `BUSY`:

| Changed | Test that fails |
| --- | --- |
| The causes are mixed up | `LostConnectionTest`, `RepeatedRequestTest`, `RunApiTest`, and `LostRedisTest` |
| A `BUSY` is not counted | The same four |

Phase 9D did it for the timers and the dashboard, with `MetricsTest`:

| Changed | Test that fails |
| --- | --- |
| A transaction is timed for another engine | `a transaction is timed for its own engine` |
| A wait that ends without a connection is not timed | `a wait without a connection is timed, too` |
| A panel uses a metric that does not exist | `every metric of the dashboard exists` |

A test cannot move the clock of PostgreSQL. Most tests move the recorded times instead, which has the same effect. `TermLimitTest` needs the exact moment of opening and closing, so it puts a function with a fixed time in front of `clock_timestamp()`, inside one transaction that is rolled back.

### Checker

The checker reads the tables after a run and does not use the code of the enrollment module. It checks BR-01, BR-03, BR-04, BR-05, and BR-06, and for the safe engine also the seat counter. BR-06 covers the times of enrollments and cancellations. Each query must return no rows. For example:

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

`./gradlew rushReport -Pruns=100` sends the same rush of 1,000 students to all three engines, 100 times each with double clicks and 100 times each without, and writes the result to `docs/results/`. It is not part of `./gradlew check`, because overselling depends on timing: a test that requires it could fail by chance.

The rush contains no cancellations. A concurrent test mixes enrolling and cancelling in one section instead.

The client also logs every accepted answer. The test compares this log with the table, so lost enrollments are found too.

### Load test

`./gradlew loadReport -Pruns=3` starts the application, PostgreSQL, Redis, and Prometheus as a separate Docker Compose project with a throwaway volume, runs both engines, and writes the report. With `-Pruns=1 -Pstudents=500` it is a quick trial, which CI runs, too. A trial writes to `load/output/` and says nothing about speed.

k6 runs from its Docker image and gets the same plan of requests as the other measurements. One iteration is one student: join the queue, wait, try up to 4 sections, and leave. 10,000 students arrive within 60 seconds, and 60% of the attempts go to 5 popular sections. Some requests are sent twice with the same key.

Four sections of at most 6 credits can never exceed 24 credits, so a rush of new students would not test BR-04 at all. Two parts of the seed prevent that, in every rush of both engines:

- About 10% of the students start with 18 or 21 credits, from 7 regular sections outside the 50 rush sections. The regular sections have a seat for everybody.
- About 10% of the students send two different requests at the same moment, like two open browser tabs. Half of them already have 18 or 21 credits. This tests BR-03 to BR-05 under concurrency.

The report shows how often each refusal code occurred. A rule that never refused anyone was not tested by that run.

About 167 students arrive per second. If a student finished in less than a second, the queue would hardly fill. Every student therefore thinks for 500 ms between the attempts. In the 12 runs of Phase 7B, the longest queue had between 4,478 and 4,810 students.

k6 silently leaves out students who are late at the end of the planned time. The scenario therefore continues for 15 more seconds, and the measurement fails when a student is missing.

The report contains:

- Enrollment latency (p50, p95, p99) and queue time, separately
- Accepted, refused by reason, and server errors. `BUSY` counts as a server error
- Checker results. The checker counts enrollments, because each one takes a seat. The report also counts the different students per section, because the naive engine can save a student twice
- The difference between the clock of Docker and the clock of the computer. Above 1%, the measurement stops
- Computer, versions, settings, seed, and commit
- CPU and memory of k6, the application, PostgreSQL, and Redis
- Students that k6 started late or not at all

### Metrics

The application publishes its metrics at `/actuator/prometheus`. The dashboard shows the enrollment latency, the queue, the answers by reason, server errors, requests, database connections, threads, CPU, the causes of `BUSY`, and for each engine the wait for a connection and the time in a transaction. The time in the dashboard starts when a thread takes the request, so it is lower than the latency that k6 measures. The report uses k6.

`krs_busy_answers_total` counts every `BUSY` with its cause: `NO_CONNECTION`, `LOCK_TIMEOUT`, `STATEMENT_TIMEOUT`, `CONNECTION_LOST`, or `REDIS`. The student does not see the cause, because the next step is always the same: repeat the request.

`krs_connection_wait_seconds` and `krs_transaction_duration_seconds` are timed for each engine. The first one ends when the request has a connection, or when it gives up. The second one ends after the commit or the rollback, so it is the time that a request keeps its connection. A test reads the names of all metrics from the dashboard, because a panel with a wrong name stays empty without an error.

The admission task also measures the length of the queue. A task of its own could wait for a frozen Redis and delay the admission.

## Public replay

This section describes the page since Phase 8D. Version 1.0.0 had one page per language and a round lecture hall.

There are two pages per language: an overview with two lecture halls, the cause, and the evidence, and a deep dive with the way of one enrollment, the race for the last seat, the double click, the recording, the decisions, and the measurements. The [specification](SHOWCASE.md) has the colors, every component, and the source of every number.

After each run, `loadReport` reads `created_at` and `cancelled_at` and writes one JSON file with the enrolled students of each rush section, in steps of 250 ms. The time starts with the first decision of the rush, and the result of the run is in the report. The page plays both files together. It is static, works without a server, and says that it is a recording of simulated students.

`demo/build.mjs` reads the reports in `docs/results/` and writes two pages per language to `demo/dist/`. The SQL on the deep dive is read from the Kotlin code, and the build stops when a statement is missing. No number is typed into the page, and `demo/test/` compares the page with the reports. The page uses no framework, loads nothing from other sites, and does not track visitors. GitHub Actions publishes it when `main` changes.

The recording has one total per section every 250 ms, and the page shows only these steps. One state holds the run, the step, and the chosen class. The seat grid, the line, and all numbers are drawn from it, so they cannot show different moments. A test reads the painted pixels of every step in a real browser and compares them with the recording.

The lecture halls show another report: the 100 smaller rushes without double clicks, with the number of different students in the fullest class of each. Only this number is measured. Who sits where, how the students move, and the part where a visitor joins are an illustration, and the page says so.

Visitors can also move the time between two students who want the last seat, and follow one enrollment through the parts of the system. Both run in the browser and are marked or written as explanations, not as measurements. `demo/test/` checks that only the naive engine can put two students in the last seat.

A recording ends with the last enrollment. It is shorter than the 60 seconds of arrivals, because all 50 sections of the rush are full by then, and later students only get refusals.

The page counts enrollments and says so. Only the 100 rushes without double clicks are shown as students, because they count different ones. The response times cover all runs of both engines. Red marks violations of a rule, and nothing else.

The naive line rises faster than the safe one, mostly because courses saved twice take extra seats. The [analysis](results/phase-6a-curve-analysis.md) has the measurements and the part of one older run that is not explained.

The file contains totals per section and time step, not one record per student, so it stays small.

## Code structure

```text
app/                    Spring Boot application, Kotlin
  src/main/kotlin/.../
    api/                refusal codes and error format
    enrollment/         EnrollmentEngine, NaiveEngine, SafeEngine
    queue/              Lua scripts, admission, permits
    run/                seed data, run status, report, gate for requests in progress
    checker/            violation queries
  src/main/resources/db/
    naive/  safe/  control/     Flyway migrations, with one shared sequence of versions
load/                   k6 script, and its addition to compose.yaml
demo/                   static pages, their build script, the pictures of the README, and the tests of both
monitoring/             Prometheus and Grafana
docs/                   documents, and results/ for published reports
prototype/              the first evidence, not changed any more
compose.yaml
```

## Versions

Choose the versions in Phase 1 from the official documentation, not from memory, and pin them.

- Spring Boot: the latest stable 4.x. Version 4.2.1 was chosen in Phase 1
- Kotlin: the version that this Spring Boot release manages, 2.4.21
- Gradle: 9.7.0, the newest version that Kotlin 2.4.21 fully supports
- Java: 25, an LTS release
- PostgreSQL: 16.16, because the prototype was measured on it
- Redis: 8.12.2
- Testcontainers: 2.0.5, managed by Spring Boot
- k6: 2.4.0. Prometheus: 3.17.0. Grafana: 13.4.1. All were the current stable releases in Phase 5B

The exact versions are in `app/build.gradle.kts`, `gradle/wrapper/gradle-wrapper.properties`, `compose.yaml`, `load/compose.yaml`, and `Dockerfile`. Images are pinned by digest. The tests read the PostgreSQL and Redis images from `compose.yaml`.

Testcontainers starts PostgreSQL with `fsync=off` by default. The project overrides this, and a test checks it.
