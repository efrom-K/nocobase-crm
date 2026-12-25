-- Disable plugin + restore prior dashboard first. Do not lose any saved document.
BEGIN;
DO $$ BEGIN IF EXISTS(SELECT FROM kn_poa_documents) OR EXISTS(SELECT FROM kn_poa_template_versions) OR EXISTS(SELECT FROM kn_poa_approvers) THEN RAISE EXCEPTION 'Documents exist: leave additive schema and snapshots in place'; END IF; END $$;
DO $$ BEGIN IF EXISTS(SELECT FROM kn_poa_new_numbers) THEN RAISE EXCEPTION 'Number reservations exist: leave additive schema intact'; END IF; END $$;
DROP TRIGGER IF EXISTS kn_poa_new_number_lock ON crm_aho_poa;
DROP FUNCTION IF EXISTS kn_poa_new_number_guard();
DROP TABLE IF EXISTS kn_poa_new_numbers,kn_poa_issue_counters;
DROP TRIGGER kn_poa_registry_lock ON crm_aho_poa;
DROP FUNCTION kn_poa_registry_guard();
DROP INDEX kn_poa_reserved_number;
DROP TABLE IF EXISTS kn_poa_signature_marks;
DROP FUNCTION IF EXISTS kn_poa_signature_guard();
DROP TABLE kn_poa_documents;
DROP TABLE kn_poa_template_versions;
DROP TABLE kn_poa_approvers;
DROP FUNCTION kn_poa_approval_immutable();
COMMIT;
