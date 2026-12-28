-- Disposable database ONLY. Deliberately different membership for page-only, tab-only, and both.
CREATE TABLE "desktopRoutes"(id bigint primary key,"createdAt" timestamptz,"updatedAt" timestamptz,"parentId" bigint,"schemaUid" text unique,type text,title text,sort int,hidden boolean,"enableTabs" boolean);
CREATE TABLE "rolesDesktopRoutes"("createdAt" timestamptz,"updatedAt" timestamptz,"roleName" text,"desktopRouteId" bigint,primary key("roleName","desktopRouteId"));
CREATE TABLE "flowModels"(uid text primary key,name text,options json);
CREATE TABLE "flowModelTreePath"(ancestor text,descendant text,depth int,async boolean,type text,sort int,primary key(ancestor,descendant));
CREATE TABLE "dataSourcesRolesResources"(id bigint,"roleName" text,"dataSourceKey" text,name text);
CREATE TABLE "dataSourcesRolesResourcesActions"("rolesResourceId" bigint,name text,"scopeId" bigint);
DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='crm_push_reader') THEN CREATE ROLE crm_push_reader NOLOGIN; END IF;END $$;
INSERT INTO "desktopRoutes"(id,"schemaUid",type,"parentId",title,sort,hidden) VALUES
 (11,'b5znz7yxpy3','page',NULL,'Реестр договоров',8,false),(12,'n3u0ryxmh0a','tabs',11,'OLD',0,true);
INSERT INTO "rolesDesktopRoutes"("roleName","desktopRouteId") VALUES ('both',11),('both',12),('onlypage',11),('onlytab',12);
INSERT INTO "dataSourcesRolesResources" SELECT 10+n,'global','main',collection FROM unnest(ARRAY['rental_contracts','forming_contracts','completed_contracts','contract_objects']) WITH ORDINALITY t(collection,n);
INSERT INTO "dataSourcesRolesResources" SELECT 20+n,'scoped','main',collection FROM unnest(ARRAY['rental_contracts','forming_contracts','completed_contracts','contract_objects']) WITH ORDINALITY t(collection,n);
INSERT INTO "dataSourcesRolesResourcesActions" SELECT id,'view',CASE WHEN id=22 THEN 45 ELSE NULL END FROM "dataSourcesRolesResources";

CREATE TABLE "desktopRoutesUiLayouts" ("desktopRouteId" bigint,"uiLayoutUid" text,"createdAt" timestamptz NOT NULL DEFAULT now(),"updatedAt" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY("desktopRouteId","uiLayoutUid"));
INSERT INTO "desktopRoutesUiLayouts"("desktopRouteId","uiLayoutUid") VALUES (11,'admin'),(12,'admin'),(11,'page-only-layout'),(12,'tab-only-layout');

CREATE TABLE "main_desktopRoutes_path" ("nodePk" bigint PRIMARY KEY,path varchar,"rootPk" bigint);
INSERT INTO "main_desktopRoutes_path" VALUES (11,'/11',11),(12,'/11/12',11);
