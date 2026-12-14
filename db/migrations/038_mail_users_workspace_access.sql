-- Let the mail service read its enrollment list using the employee's token.
LOCK TABLE "dataSourcesRolesResourcesScopes", "dataSourcesRolesResources",
  "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO "dataSourcesRolesResourcesScopes"
  (id, "createdAt", "updatedAt", "dataSourceKey", "resourceName", key, name, scope)
SELECT coalesce(max(id), 0) + 1, now(), now(), 'main', 'crm_config',
       'workspace_mail_users', 'CRM: список подключения почты', '{"key":"mail.users"}'::jsonb
FROM "dataSourcesRolesResourcesScopes"
HAVING count(*) FILTER (WHERE "dataSourceKey" = 'main' AND key = 'workspace_mail_users') = 0;

CREATE TEMP TABLE mail_workspace_roles ON COMMIT DROP AS
SELECT unnest(ARRAY['company_director', 'document_clerk']) AS role_name;

INSERT INTO "dataSourcesRolesResources"
  (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources")
       + row_number() OVER (ORDER BY spec.role_name),
       now(), now(), 'main', spec.role_name, 'crm_config', true
FROM mail_workspace_roles spec
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources" r
  WHERE r."dataSourceKey" = 'main' AND r."roleName" = spec.role_name AND r.name = 'crm_config'
);

INSERT INTO "dataSourcesRolesResourcesActions"
  (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions")
       + row_number() OVER (ORDER BY spec.role_name),
       now(), now(), r.id, 'view', '["key","value"]'::jsonb, s.id
FROM mail_workspace_roles spec
JOIN "dataSourcesRolesResources" r
  ON r."dataSourceKey" = 'main' AND r."roleName" = spec.role_name AND r.name = 'crm_config'
JOIN "dataSourcesRolesResourcesScopes" s
  ON s."dataSourceKey" = 'main' AND s.key = 'workspace_mail_users'
WHERE r."usingActionsConfig" AND NOT EXISTS (
  SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId" = r.id AND a.name = 'view'
);

DO $$
BEGIN
  IF (SELECT count(*) FROM mail_workspace_roles spec
      JOIN "dataSourcesRolesResources" r
        ON r."dataSourceKey" = 'main' AND r."roleName" = spec.role_name AND r.name = 'crm_config'
      JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
      JOIN "dataSourcesRolesResourcesScopes" s ON s.id = a."scopeId"
      WHERE r."usingActionsConfig" AND a.name = 'view' AND a.fields = '["key","value"]'::jsonb
        AND s."dataSourceKey" = 'main' AND s."resourceName" = 'crm_config'
        AND s.key = 'workspace_mail_users' AND s.scope::jsonb = '{"key":"mail.users"}') <> 2
  THEN RAISE EXCEPTION 'Unexpected mail workspace ACL'; END IF;
END $$;
