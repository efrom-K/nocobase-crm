-- One transaction. The old registry page, tab, native grids and ALL original memberships keep their IDs.
-- Pass the JS block text as psql variables (scripts/records_office_migration.py).
LOCK TABLE "desktopRoutes","rolesDesktopRoutes","flowModels","flowModelTreePath" IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE paper_tabs(tab text, grid text, block text, title text, ord integer, code text) ON COMMIT DROP;
INSERT INTO paper_tabs VALUES
 ('paperjrntab1','paperjrngrd1','paperjrnblk1','Журнал учета',1,:'journal_js'),
 ('paperouttab1','paperoutgrd1','paperoutblk1','Исходящая корреспонденция',2,:'outgoing_js');
DO $$
BEGIN
 IF (SELECT count(*) FROM "desktopRoutes" t JOIN "desktopRoutes" p ON p.id=t."parentId"
     WHERE t."schemaUid"='n3u0ryxmh0a' AND p."schemaUid"='b5znz7yxpy3' AND t.type='tabs')<>1
 THEN RAISE EXCEPTION 'Cannot identify original registry'; END IF;
 IF EXISTS (SELECT 1 FROM paper_tabs x JOIN "desktopRoutes" t ON t."schemaUid"=x.tab
    WHERE t.type<>'tabs' OR t."parentId" IS DISTINCT FROM (SELECT id FROM "desktopRoutes" WHERE "schemaUid"='b5znz7yxpy3')) THEN
    RAISE EXCEPTION 'Records office tab UID collision'; END IF;
 IF EXISTS (SELECT 1 FROM paper_tabs x JOIN "flowModels" f ON f.uid IN (x.grid,x.block)
    WHERE f.options::jsonb->>'parentId' IS DISTINCT FROM CASE WHEN f.uid=x.grid THEN x.tab ELSE x.grid END) THEN
    RAISE EXCEPTION 'Records office block UID collision'; END IF;
END $$;
INSERT INTO "desktopRoutes"(id,"createdAt","updatedAt","parentId","schemaUid",type,title,sort,hidden)
SELECT (SELECT max(id) FROM "desktopRoutes")+x.ord,now(),now(),p.id,x.tab,'tabs',x.title,x.ord,false
FROM paper_tabs x JOIN "desktopRoutes" p ON p."schemaUid"='b5znz7yxpy3'
WHERE NOT EXISTS (SELECT FROM "desktopRoutes" old WHERE old."schemaUid"=x.tab);
-- Grants are the intersection, not the union, of existing page + registry-tab roles.
INSERT INTO "rolesDesktopRoutes" ("createdAt","updatedAt","roleName","desktopRouteId")
SELECT now(),now(),old."roleName",n.id FROM "rolesDesktopRoutes" old
JOIN "desktopRoutes" t ON t.id=old."desktopRouteId" AND t."schemaUid"='n3u0ryxmh0a'
JOIN "rolesDesktopRoutes" parent ON parent."desktopRouteId"=t."parentId" AND parent."roleName"=old."roleName"
CROSS JOIN paper_tabs x JOIN "desktopRoutes" n ON n."schemaUid"=x.tab
WHERE NOT EXISTS (SELECT FROM "rolesDesktopRoutes" r WHERE r."roleName"=old."roleName" AND r."desktopRouteId"=n.id);
INSERT INTO "flowModels"(uid,name,options)
SELECT tab,tab,'{"schema":{"use":"RouteModel"}}'::json FROM paper_tabs ON CONFLICT DO NOTHING;
WITH conf AS (
 SELECT *,jsonb_build_object('rows',jsonb_build_array(jsonb_build_object('id',grid||'r','cells',
  jsonb_build_array(jsonb_build_object('id',grid||'r:cell:0','items',jsonb_build_array(block))),'sizes','[24]'::jsonb)),'version',2) AS layout
 FROM paper_tabs
)
INSERT INTO "flowModels"(uid,name,options) SELECT grid,grid,jsonb_build_object(
 'use','BlockGridModel','parent',tab,'parentId',tab,'subKey','grid','subType','object','sortIndex',0,
 'props',jsonb_build_object('rows',jsonb_build_object(grid||'r',jsonb_build_array(jsonb_build_array(block))),
 'sizes',jsonb_build_object(grid||'r','[24]'::jsonb),'rowOrder',jsonb_build_array(grid||'r'),'colGap',16,'rowGap',16,'layout',layout),
 'flowRegistry','{}'::jsonb,'stepParams',jsonb_build_object('gridSettings',jsonb_build_object('grid',jsonb_build_object('layout',layout))))::json
FROM conf ON CONFLICT DO NOTHING;
INSERT INTO "flowModels"(uid,name,options)
SELECT block,block,jsonb_build_object('use','JSBlockModel','props','{}'::jsonb,'subKey','items','subType','array',
 'parentId',grid,'sortIndex',0,'stepParams',jsonb_build_object('jsSettings',jsonb_build_object('runJs',jsonb_build_object('code',code))))::json
FROM paper_tabs ON CONFLICT DO NOTHING;
INSERT INTO "flowModelTreePath"(ancestor,descendant,depth,async,type,sort)
SELECT u.a,u.b,u.dep,false,u.typ,u.sort FROM paper_tabs x CROSS JOIN LATERAL (VALUES
 (tab,tab,0,NULL::text,NULL::integer),(grid,grid,0,'grid',NULL),(tab,grid,1,NULL,NULL),
 (block,block,0,'items',NULL),(grid,block,1,NULL,1),(tab,block,2,NULL,1)
) u(a,b,dep,typ,sort) ON CONFLICT DO NOTHING;
UPDATE "desktopRoutes" SET title='Делопроизводство',"enableTabs"=true WHERE "schemaUid"='b5znz7yxpy3';
UPDATE "desktopRoutes" SET title='Реестр договоров',sort=0,hidden=false WHERE "schemaUid"='n3u0ryxmh0a';
-- Exposes role names ONLY, not business records. Native object scopes still apply to every named object.
CREATE OR REPLACE VIEW public.crm_paperwork_global_roles AS
SELECT r."roleName" AS role_name FROM public."dataSourcesRolesResources" r
JOIN public."dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id
WHERE r."dataSourceKey"='main' AND r.name IN ('contract_objects','rental_contracts','forming_contracts','completed_contracts')
AND a.name='view' AND a."scopeId" IS NULL
GROUP BY r."roleName" HAVING count(DISTINCT r.name)=4;
REVOKE ALL ON public.crm_paperwork_global_roles FROM PUBLIC;
GRANT SELECT ON public.crm_paperwork_global_roles TO crm_push_reader;
