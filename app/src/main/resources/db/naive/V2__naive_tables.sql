-- The tables of the naive engine: the same as the safe ones, but without the guards that stop
-- overselling and double enrollment. enrolled_count is not used here and stays 0.
CREATE TABLE naive.terms (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name        text NOT NULL,
  opens_at    timestamptz NOT NULL,
  closes_at   timestamptz NOT NULL,
  max_credits smallint NOT NULL DEFAULT 24 CHECK (max_credits > 0),
  CHECK (closes_at > opens_at)
);

CREATE TABLE naive.students (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_number text NOT NULL UNIQUE,
  name           text NOT NULL
);

CREATE TABLE naive.courses (
  id      bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  code    text NOT NULL UNIQUE,
  name    text NOT NULL,
  credits smallint NOT NULL CHECK (credits BETWEEN 1 AND 6)
);

CREATE TABLE naive.sections (
  id             bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  term_id        bigint NOT NULL REFERENCES naive.terms,
  course_id      bigint NOT NULL REFERENCES naive.courses,
  name           text NOT NULL,
  capacity       integer NOT NULL CHECK (capacity > 0),
  enrolled_count integer NOT NULL DEFAULT 0,
  UNIQUE (term_id, course_id, name),
  UNIQUE (id, term_id, course_id)
);

CREATE TABLE naive.section_meetings (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  section_id  bigint NOT NULL REFERENCES naive.sections,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  starts_at   time NOT NULL,
  ends_at     time NOT NULL,
  CHECK (ends_at > starts_at)
);
CREATE INDEX ON naive.section_meetings (section_id);

CREATE TABLE naive.enrollments (
  id           bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  student_id   bigint NOT NULL REFERENCES naive.students,
  section_id   bigint NOT NULL,
  term_id      bigint NOT NULL,
  course_id    bigint NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT clock_timestamp(),
  cancelled_at timestamptz,
  FOREIGN KEY (section_id, term_id, course_id)
    REFERENCES naive.sections (id, term_id, course_id)
);
-- The safe schema gets this index from one_active_course. Without it, the naive engine would search
-- the whole table for every student, which would make the comparison unfair.
CREATE INDEX active_enrollments_by_student
  ON naive.enrollments (student_id, term_id, course_id)
  WHERE cancelled_at IS NULL;
CREATE INDEX active_enrollments_by_section
  ON naive.enrollments (section_id) WHERE cancelled_at IS NULL;
