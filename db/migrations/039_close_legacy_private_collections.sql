-- Explicit overrides prevent legacy role strategies from granting private reads.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE private_denials ON COMMIT DROP AS
SELECT role_name, 'crm_aho_files'::text AS resource_name
FROM unnest(ARRAY['accounting_dept','crm_readonly','crm_test','hr','legal_dept',
                  'member','n_safina_clerk','rental_dept']) AS role_name
UNION ALL
SELECT 'crm_readonly', resource_name
FROM unnest(ARRAY['crm_hr_private','crm_hr_files','crm_candidates']) AS resource_name;

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM private_denials p
    WHERE NOT EXISTS (SELECT FROM roles WHERE name = p.role_name)
       OR NOT EXISTS (SELECT FROM collections WHERE name = p.resource_name)
  ) THEN RAISE EXCEPTION 'Missing role or private collection'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources"
  (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources")
       + row_number() OVER (ORDER BY p.role_name, p.resource_name),
       now(), now(), 'main', p.role_name, p.resource_name, true
FROM private_denials p
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources" r
  WHERE r."dataSourceKey" = 'main' AND r."roleName" = p.role_name AND r.name = p.resource_name
);

UPDATE "dataSourcesRolesResources" r SET "usingActionsConfig" = true, "updatedAt" = now()
FROM private_denials p
WHERE r."dataSourceKey" = 'main' AND r."roleName" = p.role_name AND r.name = p.resource_name
  AND r."usingActionsConfig" IS DISTINCT FROM true;

DELETE FROM "dataSourcesRolesResourcesActions" a
USING "dataSourcesRolesResources" r, private_denials p
WHERE a."rolesResourceId" = r.id AND r."dataSourceKey" = 'main'
  AND r."roleName" = p.role_name AND r.name = p.resource_name;
