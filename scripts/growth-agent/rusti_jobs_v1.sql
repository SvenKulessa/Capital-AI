-- Additive schema candidate for a dedicated Rusti jobs database on Disk B.
-- Existing readiness.sqlite3 and LangGraph SqliteSaver schemas are NOT modified.
-- Queue admission + transitions must use BEGIN IMMEDIATE and the existing owner-local contract.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS rusti_job_v1 (
  job_id TEXT PRIMARY KEY NOT NULL CHECK(length(job_id)=64 AND job_id NOT GLOB '*[^0-9a-f]*'),
  request_sha256 TEXT NOT NULL CHECK(length(request_sha256)=64 AND request_sha256 NOT GLOB '*[^0-9a-f]*'),
  source_sha TEXT NOT NULL CHECK(length(source_sha)=40 AND source_sha NOT GLOB '*[^0-9a-f]*'),
  operation TEXT NOT NULL CHECK(operation IN ('OFFLINE_RESEARCH','RAG_INDEX_REVIEW','EVIDENCE_REVIEW')),
  state TEXT NOT NULL DEFAULT 'QUEUED' CHECK(state IN ('QUEUED','RUNNING','DONE','FAILED','BLOCKED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
  lease_token_sha256 TEXT CHECK(lease_token_sha256 IS NULL OR (length(lease_token_sha256)=64 AND lease_token_sha256 NOT GLOB '*[^0-9a-f]*')),
  lease_until_epoch INTEGER,
  result_sha256 TEXT CHECK(result_sha256 IS NULL OR (length(result_sha256)=64 AND result_sha256 NOT GLOB '*[^0-9a-f]*')),
  created_epoch INTEGER NOT NULL CHECK(created_epoch>=0),
  updated_epoch INTEGER NOT NULL CHECK(updated_epoch>=created_epoch),
  CHECK((state='RUNNING' AND lease_token_sha256 IS NOT NULL AND lease_until_epoch IS NOT NULL AND lease_until_epoch>updated_epoch) OR (state<>'RUNNING' AND lease_token_sha256 IS NULL AND lease_until_epoch IS NULL)),
  CHECK((state='DONE' AND result_sha256 IS NOT NULL) OR (state<>'DONE' AND result_sha256 IS NULL))
) WITHOUT ROWID;
-- Exactly one active CPU job; one Tokio semaphore remains required in the adapter.
CREATE UNIQUE INDEX IF NOT EXISTS rusti_single_running_v1 ON rusti_job_v1(state) WHERE state='RUNNING';
CREATE INDEX IF NOT EXISTS rusti_job_poll_v1 ON rusti_job_v1(state,created_epoch);
CREATE TRIGGER IF NOT EXISTS rusti_queue_limit_v1 BEFORE INSERT ON rusti_job_v1
WHEN NEW.state IN ('QUEUED','RUNNING') AND NOT EXISTS(SELECT 1 FROM rusti_job_v1 WHERE job_id=NEW.job_id)
 AND (SELECT count(*) FROM rusti_job_v1 WHERE state IN ('QUEUED','RUNNING'))>=16
BEGIN SELECT RAISE(ABORT,'QUEUE_FULL'); END;
CREATE TRIGGER IF NOT EXISTS rusti_job_insert_state_v1 BEFORE INSERT ON rusti_job_v1
WHEN NEW.state <> 'QUEUED' OR NEW.attempts <> 0
BEGIN SELECT RAISE(ABORT,'INVALID_INITIAL_STATE'); END;
CREATE TRIGGER IF NOT EXISTS rusti_job_identity_v1 BEFORE UPDATE ON rusti_job_v1
WHEN NEW.job_id<>OLD.job_id OR NEW.request_sha256<>OLD.request_sha256 OR NEW.source_sha<>OLD.source_sha OR NEW.operation<>OLD.operation OR NEW.created_epoch<>OLD.created_epoch
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_JOB_IDENTITY'); END;
CREATE TRIGGER IF NOT EXISTS rusti_job_transition_v1 BEFORE UPDATE ON rusti_job_v1
WHEN NOT ((OLD.state='QUEUED' AND NEW.state='RUNNING' AND NEW.attempts=OLD.attempts+1) OR
          (OLD.state='QUEUED' AND NEW.state='BLOCKED' AND NEW.attempts=OLD.attempts) OR
          (OLD.state='RUNNING' AND NEW.state IN ('DONE','FAILED','BLOCKED') AND NEW.attempts=OLD.attempts) OR
          (OLD.state='RUNNING' AND NEW.state='QUEUED' AND OLD.attempts<3 AND NEW.attempts=OLD.attempts AND NEW.updated_epoch>=OLD.lease_until_epoch))
 OR NEW.updated_epoch<OLD.updated_epoch
BEGIN SELECT RAISE(ABORT,'INVALID_JOB_TRANSITION'); END;
-- Checkpointer schema: retain LangGraph SqliteSaver via checkpoint_store.py; never manually recreate its tables.
-- WAL, busy_timeout, max database bytes, integrity_check and backup are runtime admission settings.
