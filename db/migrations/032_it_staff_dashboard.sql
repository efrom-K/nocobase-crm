-- Restore the existing IT tab and give the journal's two staff roles explicit access.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
 IF (SELECT count(*) FROM "desktopRoutes" WHERE "schemaUid" IN ('dashpage01','hometabit01')) <> 2
 OR NOT EXISTS (SELECT FROM "flowModels" WHERE uid = 'itdashblk01')
 OR EXISTS (SELECT FROM "dataSourcesRolesResources" WHERE "dataSourceKey" = 'main'
   AND name = 'crm_it_work' AND "roleName" IN ('company_director','it_staff'))
 THEN RAISE EXCEPTION 'Unexpected IT journal routes or ACL'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources") + row_number() OVER (ORDER BY role_name),
       now(), now(), 'main', role_name, 'crm_it_work', true
FROM (VALUES ('company_director'), ('it_staff')) target(role_name);

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields)
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY r.id, a.action),
       now(), now(), r.id, a.action, to_jsonb(string_to_array(a.fields, ' '))
FROM "dataSourcesRolesResources" r
CROSS JOIN (VALUES
 ('view', 'id title kind status work_on affected summary'),
 ('create', 'title kind status work_on affected summary'),
 ('update', 'title kind status work_on affected summary')
) AS a(action, fields)
WHERE r."dataSourceKey" = 'main' AND r.name = 'crm_it_work'
  AND (r."roleName" = 'it_staff' OR (r."roleName" = 'company_director' AND a.action = 'view'));

UPDATE "desktopRoutes" tab
SET "parentId" = home.id, hidden = false, sort = 5, "updatedAt" = now()
FROM "desktopRoutes" home
WHERE tab."schemaUid" = 'hometabit01' AND home."schemaUid" = 'dashpage01';
