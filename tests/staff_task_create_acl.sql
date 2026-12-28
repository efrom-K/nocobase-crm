BEGIN;
CREATE TEMP TABLE "dataSourcesRolesResources"(id bigint,"roleName" text,"dataSourceKey" text,name text,"usingActionsConfig" boolean);
CREATE TEMP TABLE "dataSourcesRolesResourcesActions"(id bigint,"createdAt" timestamptz,"updatedAt" timestamptz,"rolesResourceId" bigint,name text,fields jsonb,"scopeId" bigint);
INSERT INTO "dataSourcesRolesResources" VALUES
 (1,'company_director','main','crm_tasks',true),
 (2,'company_director_readonly','main','crm_tasks',true),
 (3,'company_director','main','crm_task_events',true),
 (4,'company_director','main','task_notifications',true),
 (5,'crm_readonly','main','crm_tasks',true),
 (6,'staff_basic','main','crm_tasks',true),
 (7,'guest','main','crm_tasks',true),
 (8,'requests_service','main','crm_tasks',true),
 (9,'hr','main','crm_tasks',true),
 (10,'anonymous','main','crm_tasks',true),
 (11,'member','main','crm_tasks',true),
 (12,'aho','main','crm_tasks',true);
INSERT INTO "dataSourcesRolesResourcesActions" (id,"rolesResourceId",name,fields,"scopeId")
SELECT id,id,'view','["id","title"]'::jsonb,id+50 FROM "dataSourcesRolesResources";
INSERT INTO "dataSourcesRolesResourcesActions" (id,"rolesResourceId",name,fields,"scopeId") VALUES
  (13,9,'create','["title","status"]',123),(14,9,'update','["status"]',456);
-- Explicit deny on AHO is not an implicit grant.
DELETE FROM "dataSourcesRolesResourcesActions" WHERE id=12;
\ir ../db/migrations/050_staff_task_create.sql
\ir ../db/migrations/050_staff_task_create.sql
DO $$
BEGIN
 IF (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE name='create') <> 6
 OR (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId" IN (1,2,5,6,11) AND name='create' AND "scopeId" IS NULL
  AND jsonb_array_length(fields)=18 AND fields @> '["title","author_id","executor_id","observers"]') <> 5
 OR EXISTS(SELECT FROM "dataSourcesRolesResourcesActions" WHERE name='create' AND ("rolesResourceId" IN (3,4,7,8,10,12) OR fields ?| ARRAY['result','pyrus_id','done_at','closed_at']))
 OR EXISTS(SELECT FROM "dataSourcesRolesResourcesActions" WHERE name='view' AND ("scopeId" <> id+50 OR fields <> '["id","title"]'))
 OR NOT EXISTS(SELECT FROM "dataSourcesRolesResourcesActions" WHERE id=13 AND "scopeId"=123 AND fields='["title","status"]')
 OR NOT EXISTS(SELECT FROM "dataSourcesRolesResourcesActions" WHERE id=14 AND "scopeId"=456 AND fields='["status"]')
 THEN RAISE EXCEPTION 'Staff task creation exceeded the authorized action or changed another scope'; END IF;
END $$;
ROLLBACK;
