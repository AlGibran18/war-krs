-- The tables of the safe engine. capacity_guard and one_active_course are a second guard: if the engine
-- had a bug, the database would still refuse the result.
CREATE TABLE safe.terms (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name        text NOT NULL,
  opens_at    timestamptz NOT NULL,
  closes_at   timestamptz NOT NULL,
  max_credits smallint NOT NULL DEFAULT 24 CHECK (max_credits > 0),
  CHECK (closes_at > opens_at)
);

CREATE TABLE safe.students (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_number text NOT NULL UNIQUE,
  name           text NOT NULL
);

CREATE TABLE safe.courses (
  id      bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  code    text NOT NULL UNIQUE,
  name    text NOT NULL,
  credits smallint NOT NULL CHECK (credits BETWEEN 1 AND 6)
);

CREATE TABLE safe.sections (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  term_id        bigint NOT NULL REFERENCES safe.terms,
  course_id      bigint NOT NULL REFERENCES safe.courses,
  name           text NOT NULL,
  capacity       integer NOT NULL CHECK (capacity > 0),
  enrolled_count integer NOT NULL DEFAULT 0,
  CONSTRAINT capacity_guard CHECK (enrolled_count BETWEEN 0 AND capacity),
  UNIQUE (term_id, course_id, name),
  UNIQUE (id, term_id, course_id)
);

CREATE TABLE safe.section_meetings (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  section_id  bigint NOT NULL REFERENCES safe.sections,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  starts_at   time NOT NULL,
  ends_at     time NOT NULL,
  CHECK (ends_at > starts_at)
);
CREATE INDEX ON safe.section_meetings (section_id);

CREATE TABLE safe.enrollments (
  id           bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_id   bigint NOT NULL REFERENCES safe.students,
  section_id   bigint NOT NULL,
  term_id      bigint NOT NULL,
  course_id    bigint NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT clock_timestamp(),
  cancelled_at timestamptz,
  FOREIGN KEY (section_id, term_id, course_id)
    REFERENCES safe.sections (id, term_id, course_id)
);
CREATE UNIQUE INDEX one_active_course
  ON safe.enrollments (student_id, term_id, course_id)
  WHERE cancelled_at IS NULL;
CREATE INDEX active_enrollments_by_section
  ON safe.enrollments (section_id) WHERE cancelled_at IS NULL;
