-- Restore shared-workspace reads for the chief accountant role.
LOCK TABLE "dataSourcesRolesResourcesScopes", "dataSourcesRolesResources",
  "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE chief_accountant_scopes ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('chat_conversation_members', 'chief_accountant_own_chat_membership', 'Главный бухгалтер: своё членство в беседах',
   '{"user_id":{"$eq":"{{ ctx.state.currentUser.id }}"}}'::jsonb),
  ('crm_config', 'chief_accountant_display_settings', 'Главный бухгалтер: настройки отображения CRM',
   '{"key":{"$in":["requests.kinds","requests.wait","requests.urgency","requests.status","requests.deptDays","requests.closedDays","contracts.expiryDays","tasks.kinds","tasks.wait","tasks.urgency","tasks.status","tasks.closedDays","hr.empType","hr.vacKinds","hr.vacStatus","calendar.ahead","calendar.dayMax","org.hrDept","org.objDept"]}}'::jsonb)
) AS scope(resource_name, scope_key, scope_name, filter);

INSERT INTO "dataSourcesRolesResourcesScopes" (id, "createdAt", "updatedAt", "dataSourceKey", "resourceName", key, name, scope)
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesScopes")
       + row_number() OVER (ORDER BY spec.scope_key), now(), now(), 'main',
       spec.resource_name, spec.scope_key, spec.scope_name, spec.filter
FROM chief_accountant_scopes spec
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResourcesScopes" s WHERE s."dataSourceKey" = 'main' AND s.key = spec.scope_key
);

CREATE TEMP TABLE chief_accountant_reads ON COMMIT DROP AS
SELECT spec.collection, spec.fields, s.id AS scope_id
FROM (VALUES
  ('users', 'all',
   '["id","nickname","username","avatar","position","status_emoji","status_text","status_until"]'::jsonb),
  ('chat_conversation_members', 'chief_accountant_own_chat_membership',
   '["id","user_id","conversation_id","last_read_at"]'::jsonb),
  ('crm_config', 'chief_accountant_display_settings', '["key","value"]'::jsonb)
) AS spec(collection, scope_key, fields)
JOIN "dataSourcesRolesResourcesScopes" s ON s."dataSourceKey" = 'main' AND s.key = spec.scope_key
UNION ALL
SELECT r.name, a.fields, a."scopeId"
FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
WHERE r."dataSourceKey" = 'main' AND a.name = 'view'
  AND ((r."roleName" = 'company_director' AND r.name = 'contract_chat_messages')
    OR (r."roleName" = 'accounting_dept' AND r.name = 'crm_vacations'));

DO $$
BEGIN
  IF (SELECT count(*) FROM chief_accountant_reads) <> 5
    OR EXISTS (SELECT FROM chief_accountant_reads WHERE scope_id IS NULL OR fields IS NULL OR fields = '[]')
    OR EXISTS (SELECT FROM chief_accountant_scopes spec
      JOIN "dataSourcesRolesResourcesScopes" s ON s."dataSourceKey" = 'main' AND s.key = spec.scope_key
      WHERE s."resourceName" IS DISTINCT FROM spec.resource_name OR s.scope::jsonb IS DISTINCT FROM spec.filter)
    OR (SELECT count(*) FROM "dataSourcesRolesResources" r
      JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
      JOIN "dataSourcesRolesResourcesScopes" s ON s.id = a."scopeId"
      WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'chief_accountant'
        AND r.name IN ('rental_contracts','forming_contracts','draft_contracts','completed_contracts')
        AND a.name = 'view' AND s.key = 'all' AND s.scope::jsonb = '{}') <> 4
  THEN RAISE EXCEPTION 'Unexpected chief accountant contract visibility or reference ACL'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources")
       + row_number() OVER (ORDER BY spec.collection), now(), now(), 'main', 'chief_accountant', spec.collection, true
FROM chief_accountant_reads spec
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources" r
  WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'chief_accountant' AND r.name = spec.collection
);

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions")
       + row_number() OVER (ORDER BY spec.collection), now(), now(), r.id, 'view', spec.fields, spec.scope_id
FROM chief_accountant_reads spec
JOIN "dataSourcesRolesResources" r
  ON r."dataSourceKey" = 'main' AND r."roleName" = 'chief_accountant' AND r.name = spec.collection
WHERE r."usingActionsConfig" AND NOT EXISTS (
  SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId" = r.id AND a.name = 'view'
);

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM chief_accountant_reads spec
    WHERE NOT EXISTS (
      SELECT FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
      WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'chief_accountant' AND r.name = spec.collection
        AND r."usingActionsConfig" AND a.name = 'view' AND a.fields = spec.fields AND a."scopeId" = spec.scope_id
    )
  ) THEN RAISE EXCEPTION 'Chief accountant ACL differs from the intended read grants'; END IF;
END $$;
