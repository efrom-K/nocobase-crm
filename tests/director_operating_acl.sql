-- Synthetic temporary ACL tables only; never run against real records.
BEGIN;
CREATE TEMP TABLE roles(name text,strategy jsonb,"allowConfigure" boolean,"allowNewMenu" boolean);
CREATE TEMP TABLE "dataSourcesRoles"("roleName" text,"dataSourceKey" text,strategy jsonb);
CREATE TEMP TABLE "dataSourcesRolesResources"(id bigint,"roleName" text,"dataSourceKey" text,name text,"usingActionsConfig" boolean);
CREATE TEMP TABLE "dataSourcesRolesResourcesActions"(id bigint,"createdAt" timestamptz,"updatedAt" timestamptz,"rolesResourceId" bigint,name text,fields jsonb,"scopeId" bigint);
INSERT INTO roles VALUES ('company_director','{"actions":[]}',false,false),('company_director_readonly','{"actions":[]}',false,false);
INSERT INTO "dataSourcesRoles" VALUES ('company_director','main','{"actions":[]}');
INSERT INTO "dataSourcesRolesResources" VALUES
 (1,'company_director','main','contract_objects',true),(2,'company_director','main','crm_it_work',true),
 (3,'company_director','main','crm_aho_routines',true),(4,'company_director','main','crm_aho_fire',true),
 (5,'company_director','main','crm_aho_mail',true),(6,'company_director','main','crm_aho_cars',true),
 (7,'company_director','main','crm_floor_plans',true),(8,'company_director','main','crm_rooms',true),
 (9,'object_manager','main','crm_floor_plans',true),(10,'object_manager','main','crm_rooms',true),
 (11,'company_director','main','crm_aho_expenses',true),(12,'company_director','main','crm_aho_poa',true),(13,'company_director','main','crm_skud_marks',true),
 (14,'company_director_readonly','main','crm_it_work',true);
INSERT INTO "dataSourcesRolesResourcesActions" (id,"rolesResourceId",name,fields,"scopeId")
SELECT id,id,'view',to_jsonb(string_to_array(fields,' ')),scope FROM (VALUES
 (1,'id name total_area',NULL::bigint),(2,'id title kind status work_on affected summary',NULL),
 (3,'id updatedAt title period day last_done_on next_on link active note',NULL),
 (4,'id object_name tenant legal_entity_id issued_on deadline_on status fixed_on issues note',NULL),
 (5,'id updatedAt kind reg_on subject counterparty object_name legal_entity_id number method track status due_on note',NULL),
 (6,'id name plate owner driver active note',NULL),(7,'building drawing',NULL),(8,'poly',NULL),
 (9,'bg_opacity bg_url building drawing height_m id object_id schematic sort title width_m',101),
 (10,'area_sqm code contract_id h heating id kind object_id plan_id poly purpose title w x y',102),
 (11,'id amount status',NULL),(12,'id number status',NULL),(13,'id employee_id day time',NULL),(14,'id title kind status work_on affected summary',NULL)
) AS f(id,fields,scope);
\ir ../db/migrations/045_director_operating_dashboard_working.sql
DO $$
BEGIN
 IF (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE name<>'view')<>11
 OR EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" WHERE name<>'view' AND ("rolesResourceId">6 OR name NOT IN ('create','update') OR "scopeId" IS NOT NULL))
 OR (SELECT fields FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=1 AND name='update')<>'["total_area"]'::jsonb
 OR (SELECT fields FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=2 AND name='update')<>'["title","kind","status","work_on","affected","summary"]'::jsonb
 OR (SELECT fields FROM "dataSourcesRolesResourcesActions" WHERE id=7)<>(SELECT fields FROM "dataSourcesRolesResourcesActions" WHERE id=9)
 OR (SELECT fields FROM "dataSourcesRolesResourcesActions" WHERE id=8)<>(SELECT fields FROM "dataSourcesRolesResourcesActions" WHERE id=10)
 OR (SELECT "scopeId" FROM "dataSourcesRolesResourcesActions" WHERE id=9)<>101
 OR (SELECT "scopeId" FROM "dataSourcesRolesResourcesActions" WHERE id=10)<>102
 OR (SELECT strategy FROM roles WHERE name='company_director')<>'{"actions":[]}'::jsonb
 THEN RAISE EXCEPTION 'Director ordinary rights escaped exact field or action scope'; END IF;
END $$;
ROLLBACK;
