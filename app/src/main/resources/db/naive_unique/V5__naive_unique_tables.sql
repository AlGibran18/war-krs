-- The tables of the naive engine once more, with one unique index against repeated courses. It shows
-- which mistakes such an index stops. Flyway itself creates schemas only in an empty database.
CREATE SCHEMA naive_unique;

CREATE TABLE naive_unique.terms (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name        text NOT NULL,
  opens_at    timestamptz NOT NULL,
  closes_at   timestamptz NOT NULL,
  max_credits smallint NOT NULL DEFAULT 24 CHECK (max_credits > 0),
  CHECK (closes_at > opens_at)
);

CREATE TABLE naive_unique.students (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_number text NOT NULL UNIQUE,
  name           text NOT NULL
);

CREATE TABLE naive_unique.courses (
  id      bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  code    text NOT NULL UNIQUE,
  name    text NOT NULL,
  credits smallint NOT NULL CHECK (credits BETWEEN 1 AND 6)
);

CREATE TABLE naive_unique.sections (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  term_id        bigint NOT NULL REFERENCES naive_unique.terms,
  course_id      bigint NOT NULL REFERENCES naive_unique.courses,
  name           text NOT NULL,
  capacity       integer NOT NULL CHECK (capacity > 0),
  enrolled_count integer NOT NULL DEFAULT 0,
  UNIQUE (term_id, course_id, name),
  UNIQUE (id, term_id, course_id)
);

CREATE TABLE naive_unique.section_meetings (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  section_id  bigint NOT NULL REFERENCES naive_unique.sections,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  starts_at   time NOT NULL,
  ends_at     time NOT NULL,
  CHECK (ends_at > starts_at)
);
CREATE INDEX ON naive_unique.section_meetings (section_id);

CREATE TABLE naive_unique.enrollments (
  id           bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_id   bigint NOT NULL REFERENCES naive_unique.students,
  section_id   bigint NOT NULL,
  term_id      bigint NOT NULL,
  course_id    bigint NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT clock_timestamp(),
  cancelled_at timestamptz,
  FOREIGN KEY (section_id, term_id, course_id)
    REFERENCES naive_unique.sections (id, term_id, course_id)
);
-- The only difference from the naive schema. There, an index on the same columns is not unique.
CREATE UNIQUE INDEX one_active_course
  ON naive_unique.enrollments (student_id, term_id, course_id)
  WHERE cancelled_at IS NULL;
CREATE INDEX active_enrollments_by_section
  ON naive_unique.enrollments (section_id) WHERE cancelled_at IS NULL;
