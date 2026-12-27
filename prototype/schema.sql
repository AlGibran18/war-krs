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
