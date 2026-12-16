-- DRAFT ONLY. No production execution. Not a CLI-generated migration yet.
-- Existing private schema; fail on a naming collision. No new role, grants,
-- SECURITY DEFINER function, extension, trigger, scheduler, or public RPC.
BEGIN;
CREATE TABLE private.cai_act_receipt_claims (
  tenant_sha256 text NOT NULL CHECK (tenant_sha256 ~ '^[0-9a-f]{64}$' AND tenant_sha256 <> repeat('0',64)),
  request_id text NOT NULL CHECK (request_id ~ '^[0-9a-f]{64}$' AND request_id <> repeat('0',64)),
  request_sha256 text NOT NULL CHECK (request_sha256 ~ '^[0-9a-f]{64}$' AND request_sha256 <> repeat('0',64)),
  operator_pin_sha256 text NOT NULL CHECK (operator_pin_sha256 ~ '^[0-9a-f]{64}$' AND operator_pin_sha256 <> repeat('0',64)),
  source_sha text NOT NULL CHECK (source_sha ~ '^[0-9a-f]{40}$' AND source_sha <> repeat('0',40)),
  run_id text NOT NULL CHECK (run_id ~ '^[0-9a-f]{32}$' AND run_id <> repeat('0',32)),
  role text NOT NULL CHECK (role IN ('A','B','C','D','E')),
  generation bigint NOT NULL CHECK (generation BETWEEN 1 AND 9007199254740991),
  tool text NOT NULL CHECK (tool IN ('cai_act_ingest_receipt','cai_act_get_efficiency_metrics','cai_act_get_prompt_optimization')),
  deadline_ms bigint NOT NULL CHECK (deadline_ms BETWEEN 1 AND 9007199254740991),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (tool <> 'cai_act_ingest_receipt' OR role IN ('A','B','C','D')),
  PRIMARY KEY (tenant_sha256, request_id)
);

CREATE TABLE private.cai_act_receipts (
  tenant_sha256 text NOT NULL CHECK (tenant_sha256 ~ '^[0-9a-f]{64}$' AND tenant_sha256 <> repeat('0',64)),
  run_id text NOT NULL CHECK (run_id ~ '^[0-9a-f]{32}$' AND run_id <> repeat('0',32)),
  receipt_sha256 text NOT NULL CHECK (receipt_sha256 ~ '^[0-9a-f]{64}$' AND receipt_sha256 <> repeat('0',64)),
  source_sha text NOT NULL CHECK (source_sha ~ '^[0-9a-f]{40}$' AND source_sha <> repeat('0',40)),
  head_sha text NOT NULL CHECK (head_sha ~ '^[0-9a-f]{40}$' AND head_sha <> repeat('0',40)),
  provenance_sha256 text NOT NULL CHECK (provenance_sha256 ~ '^[0-9a-f]{64}$' AND provenance_sha256 <> repeat('0',64)),
  workstream text NOT NULL CHECK (workstream IN ('A','B','C','D')),
  receipt_json text NOT NULL CHECK (octet_length(receipt_json) BETWEEN 1 AND 8192),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_sha256, run_id),
  UNIQUE (tenant_sha256, receipt_sha256),
  CHECK (encode(sha256(convert_to(receipt_json, 'UTF8')), 'hex') = receipt_sha256),
  CHECK (jsonb_typeof(receipt_json::jsonb) = 'object'),
  CHECK ((receipt_json::jsonb ->> 'schema') IS NOT DISTINCT FROM 'CAI_ACT_RECEIPT@1-CANDIDATE'),
  CHECK ((receipt_json::jsonb ->> 'runId') IS NOT DISTINCT FROM run_id),
  CHECK ((receipt_json::jsonb ->> 'sourceSha') IS NOT DISTINCT FROM source_sha),
  CHECK ((receipt_json::jsonb ->> 'headSha') IS NOT DISTINCT FROM head_sha),
  CHECK ((receipt_json::jsonb ->> 'provenanceDigest') IS NOT DISTINCT FROM provenance_sha256),
  CHECK ((receipt_json::jsonb ->> 'workstream') IS NOT DISTINCT FROM workstream)
);

ALTER TABLE private.cai_act_receipt_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_receipt_claims FORCE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_receipts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.cai_act_receipt_claims, private.cai_act_receipts FROM PUBLIC, anon, authenticated, service_role;
-- No permissive policy or runtime grant in this inactive draft. The final
-- independently authenticated tenant/role mapping, narrow writer/reader grants,
-- effective privileges (including inherited roles/BYPASSRLS), retention and
-- authoritative generation-lock implementation are separate pre-activation evidence.
COMMIT;
