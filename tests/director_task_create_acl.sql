BEGIN;
CREATE TEMP TABLE roles(name text,strategy jsonb,"allowConfigure" boolean,"allowNewMenu" boolean);
CREATE TEMP TABLE "dataSourcesRoles"("roleName" text,"dataSourceKey" text,strategy jsonb);
CREATE TEMP TABLE "dataSourcesRolesResources"(id bigint,"roleName" text,"dataSourceKey" text,name text,"usingActionsConfig" boolean);
CREATE TEMP TABLE "dataSourcesRolesResourcesActions"(id bigint,"createdAt" timestamptz,"updatedAt" timestamptz,"rolesResourceId" bigint,name text,fields jsonb,"scopeId" bigint);
INSERT INTO roles VALUES ('company_director','{"actions":[]}',false,false),('company_director_readonly','{"actions":[]}',false,false);
INSERT INTO "dataSourcesRoles" VALUES ('company_director','main','{"actions":[]}'),('company_director_readonly','main','{"actions":[]}');
INSERT INTO "dataSourcesRolesResources" VALUES (1,'company_director','main','crm_tasks',true),
  (2,'company_director_readonly','main','crm_tasks',true),(3,'company_director','main','crm_task_events',true),
  (4,'company_director','main','task_notifications',true);
INSERT INTO "dataSourcesRolesResourcesActions" (id,"rolesResourceId",name,fields)
SELECT id,id,'view',to_jsonb(string_to_array(fields,' ')) FROM (VALUES
 (1,'id title description kind urgency due_date status due_moved executor_id executor_name controller_id controller_name author_id author_name object_name contract_id employee_id source observers result'),
 (2,'id title'),(3,'id text'),(4,'id title')) AS f(id,fields);
\ir ../db/migrations/048_director_task_create.sql
\ir ../db/migrations/048_director_task_create.sql
DO $$
BEGIN
 IF (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE name <> 'view') <> 1
 OR (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=1 AND name='create' AND "scopeId" IS NULL
  AND jsonb_array_length(fields)=18 AND fields @> '["title","author_id","executor_id","observers"]') <> 1
 OR EXISTS(SELECT FROM "dataSourcesRolesResourcesActions" WHERE name='create' AND fields ?| ARRAY['result','pyrus_id','done_at','closed_at'])
 THEN RAISE EXCEPTION 'Task creation grant exceeded the form or escaped director role'; END IF;
END $$;
ROLLBACK;
