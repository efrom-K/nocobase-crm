-- Only ordinary task creation for the writable director role.
-- No global fallback, no write access to existing tasks, no direct notice creation.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  target bigint;
  allowed jsonb := '["title","description","kind","urgency","due_date","status","due_moved","executor_id","executor_name","controller_id","controller_name","author_id","author_name","object_name","contract_id","employee_id","source","observers"]';
BEGIN
  IF (SELECT count(*) FROM roles WHERE name='company_director' AND strategy::jsonb->'actions'='[]'::jsonb
      AND NOT "allowConfigure" AND NOT "allowNewMenu") <> 1
    OR (SELECT count(*) FROM "dataSourcesRoles" WHERE "dataSourceKey"='main' AND "roleName"='company_director'
      AND strategy::jsonb->'actions'='[]'::jsonb) <> 1
    OR (SELECT count(*) FROM "dataSourcesRolesResources" WHERE "dataSourceKey"='main'
      AND "roleName"='company_director' AND name='crm_tasks' AND "usingActionsConfig") <> 1
    THEN RAISE EXCEPTION 'Unexpected writable director ACL; refusing to alter task permissions'; END IF;
  SELECT id INTO STRICT target FROM "dataSourcesRolesResources" WHERE "dataSourceKey"='main'
      AND "roleName"='company_director' AND name='crm_tasks';
  IF (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=target
    AND name='view' AND "scopeId" IS NULL AND fields::jsonb @> allowed) <> 1
    THEN RAISE EXCEPTION 'Director task view does not match expected existing fields'; END IF;
  IF EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=target AND name='create') THEN
    IF (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=target AND name='create'
      AND fields::jsonb @> allowed AND fields::jsonb <@ allowed AND "scopeId" IS NULL) <> 1
      THEN RAISE EXCEPTION 'Unexpected existing director task create action'; END IF;
    RETURN;
  END IF;
  INSERT INTO "dataSourcesRolesResourcesActions" (id,"createdAt","updatedAt","rolesResourceId",name,fields)
    VALUES ((SELECT coalesce(max(id),0)+1 FROM "dataSourcesRolesResourcesActions"),now(),now(),target,'create',allowed);
END $$;
