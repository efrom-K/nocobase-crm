-- Additive, does not alter HR or legacy registry ACLs. Not a NocoBase API collection.
CREATE TABLE IF NOT EXISTS kn_poa_documents (
 registry_id bigint PRIMARY KEY REFERENCES crm_aho_poa(id) ON DELETE RESTRICT,
 owner_id bigint NOT NULL, request_id uuid NOT NULL, document_no text NOT NULL UNIQUE,
 issued_at timestamptz NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 template_key text NOT NULL, template_version text NOT NULL, fingerprint text NOT NULL,
 sealed text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz, revoked_by bigint,
 UNIQUE(owner_id,request_id), CHECK(issued_at<=starts_at AND starts_at<ends_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS kn_poa_reserved_number ON crm_aho_poa(number) WHERE number LIKE 'АХО-Д/%';
REVOKE ALL ON kn_poa_documents FROM PUBLIC;
-- 0.2.5: append-only audit of a human confirmation of physical signature.
-- The sealed printable original is never changed; no electronic signature is produced.
CREATE TABLE IF NOT EXISTS kn_poa_signature_marks (
 registry_id bigint PRIMARY KEY REFERENCES kn_poa_documents(registry_id) ON DELETE RESTRICT,
 signed_by bigint NOT NULL, signed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON kn_poa_signature_marks FROM PUBLIC;
CREATE OR REPLACE FUNCTION kn_poa_signature_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'A signature confirmation is immutable'; END IF;
 NEW.signed_at:=clock_timestamp();
 IF current_setting('kn_poa.sign_id',true) IS DISTINCT FROM NEW.registry_id::text OR
    NOT EXISTS (SELECT 1 FROM kn_poa_documents d JOIN crm_aho_poa p ON p.id=d.registry_id
     WHERE d.registry_id=NEW.registry_id AND d.owner_id=NEW.signed_by AND p.status='awaiting_signature'
       AND d.revoked_at IS NULL AND NEW.signed_at<d.ends_at AND clock_timestamp()<d.ends_at)
 THEN RAISE EXCEPTION 'Signature confirmation is not allowed'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS kn_poa_signature_lock ON kn_poa_signature_marks;
CREATE TRIGGER kn_poa_signature_lock BEFORE INSERT OR UPDATE OR DELETE ON kn_poa_signature_marks FOR EACH ROW EXECUTE FUNCTION kn_poa_signature_guard();

CREATE OR REPLACE FUNCTION kn_poa_registry_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM kn_poa_documents WHERE registry_id=OLD.id) AND
   (to_jsonb(NEW) - ARRAY['status','updatedAt','updatedById']) IS DISTINCT FROM
   (to_jsonb(OLD) - ARRAY['status','updatedAt','updatedById']) THEN
   RAISE EXCEPTION 'Generated document fields cannot be changed';
 END IF;
 IF EXISTS(SELECT 1 FROM kn_poa_documents WHERE registry_id=OLD.id) AND NEW.status IS DISTINCT FROM OLD.status
   AND (
    (coalesce(OLD.status,'') IN ('active','awaiting_signature','draft_incomplete') AND NEW.status='revoked' AND
     current_setting('kn_poa.revoke_id',true)=OLD.id::text)
    OR
    (OLD.status='awaiting_signature' AND NEW.status='active' AND
     current_setting('kn_poa.sign_id',true)=OLD.id::text AND
     EXISTS (SELECT 1 FROM kn_poa_signature_marks m JOIN kn_poa_documents d ON d.registry_id=m.registry_id
      WHERE m.registry_id=OLD.id AND m.signed_by=d.owner_id AND m.signed_at<d.ends_at AND d.revoked_at IS NULL))
   ) IS NOT TRUE THEN
   RAISE EXCEPTION 'Cannot reactivate a revoked document';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS kn_poa_registry_lock ON crm_aho_poa;
CREATE TRIGGER kn_poa_registry_lock BEFORE UPDATE ON crm_aho_poa FOR EACH ROW EXECUTE FUNCTION kn_poa_registry_guard();

CREATE TABLE IF NOT EXISTS kn_poa_approvers(user_id bigint PRIMARY KEY);
CREATE TABLE IF NOT EXISTS kn_poa_template_versions(
 seq bigserial PRIMARY KEY,issuer_id bigint NOT NULL,form_key text NOT NULL,version uuid NOT NULL UNIQUE,
 fingerprint text NOT NULL UNIQUE,approver_id bigint NOT NULL,approved_at timestamptz NOT NULL DEFAULT now(),
 form jsonb NOT NULL CHECK(jsonb_typeof(form)='object'));
CREATE INDEX IF NOT EXISTS kn_poa_templates_current ON kn_poa_template_versions(issuer_id,form_key,seq DESC);
REVOKE ALL ON kn_poa_approvers,kn_poa_template_versions FROM PUBLIC;
CREATE OR REPLACE FUNCTION kn_poa_approval_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Template approvals are immutable; create a new version'; END $$;
DROP TRIGGER IF EXISTS kn_poa_approval_lock ON kn_poa_template_versions;
CREATE TRIGGER kn_poa_approval_lock BEFORE UPDATE OR DELETE ON kn_poa_template_versions FOR EACH ROW EXECUTE FUNCTION kn_poa_approval_immutable();

-- 0.2: additive per-principal civil-year counters; none of the historical numbers is rewritten.
CREATE TABLE IF NOT EXISTS kn_poa_issue_counters (
 issuer_id bigint NOT NULL, issue_year integer NOT NULL CHECK(issue_year BETWEEN 1900 AND 2099),
 prefix text NOT NULL, last_no bigint NOT NULL CHECK(last_no>0),
 PRIMARY KEY(issuer_id,issue_year), UNIQUE(prefix,issue_year)
);
-- Also serialize collisions with other/manual writers, without a unique index scanning or rewriting old rows.
CREATE TABLE IF NOT EXISTS kn_poa_new_numbers (number text PRIMARY KEY, registry_id bigint NOT NULL);
REVOKE ALL ON kn_poa_issue_counters, kn_poa_new_numbers FROM PUBLIC;
CREATE OR REPLACE FUNCTION kn_poa_new_number_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.number IS NULL OR NEW.number !~ '^[А-ЯЁ]{1,6}/[0-9]{2}/[0-9]{2,}$' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.number IS NOT DISTINCT FROM OLD.number THEN RETURN NEW; END IF;
 IF EXISTS (SELECT 1 FROM crm_aho_poa WHERE number=NEW.number AND id<>NEW.id) THEN RAISE EXCEPTION 'Document number is already registered'; END IF;
 INSERT INTO kn_poa_new_numbers(number,registry_id) VALUES(NEW.number,NEW.id);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS kn_poa_new_number_lock ON crm_aho_poa;
CREATE TRIGGER kn_poa_new_number_lock BEFORE INSERT OR UPDATE OF number ON crm_aho_poa FOR EACH ROW EXECUTE FUNCTION kn_poa_new_number_guard();
