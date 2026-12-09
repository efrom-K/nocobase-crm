-- Extend contract operations for the existing document clerk role.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE clerk_contract_operations ON COMMIT DROP AS
SELECT r.id AS resource_id, op.action, op.fields
FROM "dataSourcesRolesResources" r
JOIN (VALUES
  ('rental_contracts', 'destroy', NULL::jsonb),
  ('forming_contracts', 'destroy', NULL),
  ('draft_contracts', 'destroy', NULL),
  ('completed_contracts', 'destroy', NULL),
  ('contract_addendums', 'destroy', NULL),
  ('contract_contacts', 'destroy', NULL),
  ('contract_price_periods', 'destroy', NULL),
  ('contract_history', 'destroy', NULL),
  ('contract_chat_messages', 'destroy', NULL),
  ('contract_chat_messages', 'create', '["message","contract_id","author_id","created_at","owner_contract_id","source","attachment_id"]'),
  ('contract_chat_messages', 'update', '["owner_contract_id","source"]')
) op(collection, action, fields) ON op.collection = r.name
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'document_clerk';

DO $$
BEGIN
  IF (SELECT count(*) FROM clerk_contract_operations) <> 11 THEN
    RAISE EXCEPTION 'Missing clerk contract resources';
  END IF;
END $$;

UPDATE "dataSourcesRolesResourcesActions" a
SET fields = COALESCE(a.fields::jsonb, '[]'::jsonb) || CASE r.name
  WHEN 'completed_contracts' THEN '["closure_state","closure_termination_mode","closure_documents","closure_deposit_action","closure_deposit_remainder","closure_deposit_amount","closure_deposit_refund","closing_files","contract_members"]'::jsonb
  WHEN 'forming_contracts' THEN '["current_stage","contract_members"]'::jsonb
  ELSE '["contract_members"]'::jsonb
END
FROM "dataSourcesRolesResources" r
WHERE a."rolesResourceId" = r.id AND r."dataSourceKey" = 'main' AND r."roleName" = 'document_clerk'
  AND r.name IN ('rental_contracts','forming_contracts','completed_contracts','draft_contracts') AND a.name = 'update';

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY op.resource_id, op.action),
       now(), now(), op.resource_id, op.action, op.fields, s.id
FROM clerk_contract_operations op
JOIN "dataSourcesRolesResourcesScopes" s ON s."dataSourceKey" = 'main' AND s.key = 'all' AND s."resourceName" IS NULL
WHERE NOT EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId" = op.resource_id AND a.name = op.action);
