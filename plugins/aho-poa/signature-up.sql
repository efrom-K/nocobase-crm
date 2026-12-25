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
-- Existing kn_poa_registry_lock already calls kn_poa_registry_guard; no recreation is required.
