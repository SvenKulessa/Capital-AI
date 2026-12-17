-- TEST ONLY. Run exclusively after the existing PG17 isolation preflight.
-- Never place this file under supabase/migrations or execute against a DSN.
BEGIN;
CREATE TABLE private.cai_e06_fixture_authority (
  tenant_sha256 text NOT NULL,
  operator_pin_sha256 text NOT NULL,
  role text NOT NULL,
  generation bigint NOT NULL CHECK (generation > 0),
  active boolean NOT NULL,
  PRIMARY KEY (tenant_sha256,operator_pin_sha256,role)
);
INSERT INTO private.cai_e06_fixture_authority VALUES
  (repeat('a',64),repeat('2',64),'A',1,true),
  (repeat('b',64),repeat('3',64),'B',1,true);
ALTER TABLE private.cai_e06_fixture_authority ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.cai_e06_fixture_authority FORCE ROW LEVEL SECURITY;
REVOKE ALL ON private.cai_e06_fixture_authority FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON private.cai_e06_fixture_authority TO cai_writer_a,cai_reader_a,cai_writer_b,cai_reader_b;
CREATE POLICY e06_auth_a_read ON private.cai_e06_fixture_authority FOR SELECT TO cai_writer_a,cai_reader_a USING (tenant_sha256=repeat('a',64));
CREATE POLICY e06_auth_b_read ON private.cai_e06_fixture_authority FOR SELECT TO cai_writer_b,cai_reader_b USING (tenant_sha256=repeat('b',64));
-- The Python fixture already grants tenant-scoped receipt access. Claims need
-- separate disposable fixture grants and policies; no production grants change.
GRANT SELECT,INSERT ON private.cai_act_receipt_claims TO cai_writer_a,cai_writer_b;
GRANT SELECT ON private.cai_act_receipt_claims TO cai_reader_a,cai_reader_b;
CREATE POLICY e06_claim_a_read ON private.cai_act_receipt_claims FOR SELECT TO cai_writer_a,cai_reader_a USING (tenant_sha256=repeat('a',64));
CREATE POLICY e06_claim_b_read ON private.cai_act_receipt_claims FOR SELECT TO cai_writer_b,cai_reader_b USING (tenant_sha256=repeat('b',64));
CREATE POLICY e06_claim_a_insert ON private.cai_act_receipt_claims FOR INSERT TO cai_writer_a WITH CHECK (tenant_sha256=repeat('a',64));
CREATE POLICY e06_claim_b_insert ON private.cai_act_receipt_claims FOR INSERT TO cai_writer_b WITH CHECK (tenant_sha256=repeat('b',64));
COMMIT;
