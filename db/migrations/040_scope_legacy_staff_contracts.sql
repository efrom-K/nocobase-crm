-- Legacy staff use active contract summaries from assigned objects only.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions",
  "dataSourcesRolesResourcesScopes" IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
  IF (SELECT count(*) FROM "dataSourcesRolesResourcesScopes"
      WHERE "dataSourceKey" = 'main' AND "resourceName" = 'rental_contracts'
        AND key = 'manager_registry_rental_contracts'
        AND scope::jsonb = '{"$or":[{"crm_assigned_object":{"manager_user_id":{"$eq":"{{ ctx.state.currentUser.id }}"}}},{"crm_assigned_object":{"senior_user_id":{"$eq":"{{ ctx.state.currentUser.id }}"}}}]}') <> 1
  THEN RAISE EXCEPTION 'Missing or unexpected assigned-object scope'; END IF;
END $$;

CREATE TEMP TABLE legacy_staff_contracts (name text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO legacy_staff_contracts VALUES
  ('rental_contracts'), ('forming_contracts'), ('draft_contracts'), ('completed_contracts');

INSERT INTO "dataSourcesRolesResources"
  (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources")
       + row_number() OVER (ORDER BY c.name), now(), now(), 'main', 'crm_test', c.name, true
FROM legacy_staff_contracts c
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources" r
  WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'crm_test' AND r.name = c.name
);

UPDATE "dataSourcesRolesResources" r SET "usingActionsConfig" = true, "updatedAt" = now()
FROM legacy_staff_contracts c
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'crm_test' AND r.name = c.name
  AND r."usingActionsConfig" IS DISTINCT FROM true;

DELETE FROM "dataSourcesRolesResourcesActions" a
USING "dataSourcesRolesResources" r, legacy_staff_contracts c
WHERE a."rolesResourceId" = r.id AND r."dataSourceKey" = 'main'
  AND r."roleName" = 'crm_test' AND r.name = c.name;

INSERT INTO "dataSourcesRolesResourcesActions"
  (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) + 1 FROM "dataSourcesRolesResourcesActions"),
       now(), now(), r.id, 'view',
       '["id","object_id","object_name","tenant_name","contract_number","end_date"]'::jsonb, s.id
FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesScopes" s
  ON s."dataSourceKey" = r."dataSourceKey" AND s."resourceName" = r.name
  AND s.key = 'manager_registry_rental_contracts'
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'crm_test' AND r.name = 'rental_contracts';
