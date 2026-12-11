-- Share ordinary workspace reads without inheriting the chief accountant's
-- organization-wide contract correspondence access.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE object_accountant_reads ON COMMIT DROP AS
SELECT r.name, a.fields, a."scopeId" AS scope_id
FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'chief_accountant' AND r."usingActionsConfig" AND a.name = 'view'
  AND r.name IN ('users','chat_conversation_members','crm_config','crm_vacations');

DO $$
BEGIN
  IF (SELECT count(*) FROM object_accountant_reads) <> 4
    OR EXISTS (SELECT FROM object_accountant_reads WHERE scope_id IS NULL OR fields IS NULL OR fields = '[]')
  THEN RAISE EXCEPTION 'Missing or unexpected workspace read ACL'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources")
       + row_number() OVER (ORDER BY spec.name), now(), now(), 'main', 'object_accountant', spec.name, true
FROM object_accountant_reads spec
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources" r
  WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'object_accountant' AND r.name = spec.name
);

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions")
       + row_number() OVER (ORDER BY spec.name), now(), now(), r.id, 'view', spec.fields, spec.scope_id
FROM object_accountant_reads spec JOIN "dataSourcesRolesResources" r
  ON r."dataSourceKey" = 'main' AND r."roleName" = 'object_accountant' AND r.name = spec.name
WHERE r."usingActionsConfig" AND NOT EXISTS (
  SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId" = r.id AND a.name = 'view'
);

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM object_accountant_reads spec WHERE NOT EXISTS (
      SELECT FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
      WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'object_accountant' AND r.name = spec.name
        AND r."usingActionsConfig" AND a.name = 'view' AND a.fields = spec.fields AND a."scopeId" = spec.scope_id
    )
  ) THEN RAISE EXCEPTION 'Object accountant ACL differs from the intended read grants'; END IF;
END $$;
