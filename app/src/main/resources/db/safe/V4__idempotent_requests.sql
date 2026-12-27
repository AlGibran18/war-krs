-- The answers of decided requests. Each one is written in the transaction of its decision.
CREATE TABLE safe.idempotent_requests (
  student_id      bigint NOT NULL REFERENCES safe.students,
  idempotency_key uuid NOT NULL,
  fingerprint     text NOT NULL,
  http_status     smallint NOT NULL,
  response        jsonb NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (student_id, idempotency_key)
);
