-- Add contract editing to the existing clerk and director roles.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE standard_contract_writes ON COMMIT DROP AS
SELECT target.id AS resource_id, a.name, a.fields, a."scopeId"
FROM "dataSourcesRolesResources" source
JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = source.id
JOIN "dataSourcesRolesResources" target ON target."dataSourceKey" = source."dataSourceKey" AND target.name = source.name
WHERE source."dataSourceKey" = 'main' AND source."roleName" = 'contract_editor'
  AND target."roleName" IN ('company_director','document_clerk')
  AND a.name IN ('create','update')
  AND source.name IN ('rental_contracts','forming_contracts','draft_contracts','completed_contracts',
    'contract_addendums','contract_contacts','contract_price_periods','contract_history');

DO $$
BEGIN
  IF (SELECT count(*) FROM standard_contract_writes) <> 32
    OR EXISTS (SELECT FROM standard_contract_writes WHERE fields IS NULL OR fields = '[]')
    OR EXISTS (SELECT FROM standard_contract_writes t JOIN "dataSourcesRolesResourcesActions" a
      ON a."rolesResourceId" = t.resource_id AND a.name = t.name)
  THEN RAISE EXCEPTION 'Unexpected existing grants for contract editing'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY resource_id, name),
       now(), now(), resource_id, name, fields, "scopeId"
FROM standard_contract_writes;
