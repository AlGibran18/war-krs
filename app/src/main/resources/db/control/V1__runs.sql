CREATE TABLE control.runs (
  id          bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  engine      text NOT NULL,
  seed        bigint NOT NULL,
  students    integer NOT NULL CHECK (students > 0),
  status      text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FINISHED')),
  started_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  report      jsonb,
  CHECK ((status = 'FINISHED') = (finished_at IS NOT NULL AND report IS NOT NULL))
);
-- Only one run can be active at a time.
CREATE UNIQUE INDEX one_active_run ON control.runs ((true)) WHERE status = 'ACTIVE';
