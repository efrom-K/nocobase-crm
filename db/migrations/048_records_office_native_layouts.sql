-- NocoBase 2.2.7 plugin-ui-layout filters accessible desktopRoutes by layout UID.
-- The 047 route insert bypasses the plugin's desktopRoutes:create layout-association hook.
-- Mirror only the overlap of the existing registry page and its native tab.
BEGIN;
LOCK TABLE "desktopRoutes","desktopRoutesUiLayouts","main_desktopRoutes_path" IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
 IF (SELECT count(*) FROM "desktopRoutes" t JOIN "desktopRoutes" p ON p.id=t."parentId"
     WHERE t."schemaUid" IN ('n3u0ryxmh0a','paperjrntab1','paperouttab1') AND p."schemaUid"='b5znz7yxpy3' AND t.type='tabs')<>3
 THEN RAISE EXCEPTION 'Cannot identify all three registry tabs'; END IF;
 IF NOT EXISTS (SELECT FROM "desktopRoutes" old
 JOIN "desktopRoutesUiLayouts" s ON s."desktopRouteId"=old.id
 JOIN "desktopRoutesUiLayouts" p ON p."desktopRouteId"=old."parentId" AND p."uiLayoutUid"=s."uiLayoutUid"
 WHERE old."schemaUid"='n3u0ryxmh0a') THEN RAISE EXCEPTION 'Original registry has no common layout'; END IF;
 IF NOT EXISTS (SELECT FROM "desktopRoutes" old
 JOIN "main_desktopRoutes_path" parent ON parent."nodePk"=old."parentId"
 JOIN "main_desktopRoutes_path" child ON child."nodePk"=old.id
 WHERE old."schemaUid"='n3u0ryxmh0a' AND child.path=parent.path||'/'||old.id::text
 AND child."rootPk"=parent."rootPk") THEN RAISE EXCEPTION 'Original registry has no consistent route path'; END IF;
 IF EXISTS (SELECT FROM "desktopRoutes" n JOIN "main_desktopRoutes_path" parent ON parent."nodePk"=n."parentId"
 JOIN "main_desktopRoutes_path" child ON child."nodePk"=n.id
 WHERE n."schemaUid" IN ('paperjrntab1','paperouttab1') AND
 (child.path IS DISTINCT FROM parent.path||'/'||n.id::text OR child."rootPk" IS DISTINCT FROM parent."rootPk"))
 THEN RAISE EXCEPTION 'Unexpected existing route path'; END IF;
END $$;
INSERT INTO "desktopRoutesUiLayouts" ("desktopRouteId","uiLayoutUid","createdAt","updatedAt")
SELECT n.id,s."uiLayoutUid",now(),now()
FROM "desktopRoutes" n JOIN "desktopRoutes" old ON old."schemaUid"='n3u0ryxmh0a' AND old."parentId"=n."parentId"
JOIN "desktopRoutesUiLayouts" s ON s."desktopRouteId"=old.id
JOIN "desktopRoutesUiLayouts" p ON p."desktopRouteId"=old."parentId" AND p."uiLayoutUid"=s."uiLayoutUid"
WHERE n."schemaUid" IN ('paperjrntab1','paperouttab1')
AND NOT EXISTS (SELECT FROM "desktopRoutesUiLayouts" x WHERE x."desktopRouteId"=n.id AND x."uiLayoutUid"=s."uiLayoutUid")
ON CONFLICT DO NOTHING;
-- NocoBase adjacencyList tree repository also materializes the ancestry in this table.
INSERT INTO "main_desktopRoutes_path" ("nodePk",path,"rootPk")
SELECT n.id,parent.path||'/'||n.id::text,parent."rootPk"
FROM "desktopRoutes" n JOIN "main_desktopRoutes_path" parent ON parent."nodePk"=n."parentId"
WHERE n."schemaUid" IN ('paperjrntab1','paperouttab1') AND NOT EXISTS
(SELECT FROM "main_desktopRoutes_path" x WHERE x."nodePk"=n.id);
COMMIT;
