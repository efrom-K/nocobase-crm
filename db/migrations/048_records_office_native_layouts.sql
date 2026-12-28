-- NocoBase 2.2.7 plugin-ui-layout filters accessible desktopRoutes by layout UID.
-- The 047 route insert bypasses the plugin's desktopRoutes:create layout-association hook.
-- Mirror only the overlap of the existing registry page and its native tab.
BEGIN;
LOCK TABLE "desktopRoutes","desktopRoutesUiLayouts" IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
 IF (SELECT count(*) FROM "desktopRoutes" t JOIN "desktopRoutes" p ON p.id=t."parentId"
     WHERE t."schemaUid" IN ('n3u0ryxmh0a','paperjrntab1','paperouttab1') AND p."schemaUid"='b5znz7yxpy3' AND t.type='tabs')<>3
 THEN RAISE EXCEPTION 'Cannot identify all three registry tabs'; END IF;
 IF NOT EXISTS (SELECT FROM "desktopRoutes" old
 JOIN "desktopRoutesUiLayouts" s ON s."desktopRouteId"=old.id
 JOIN "desktopRoutesUiLayouts" p ON p."desktopRouteId"=old."parentId" AND p."uiLayoutUid"=s."uiLayoutUid"
 WHERE old."schemaUid"='n3u0ryxmh0a') THEN RAISE EXCEPTION 'Original registry has no common layout'; END IF;
END $$;
INSERT INTO "desktopRoutesUiLayouts" ("desktopRouteId","uiLayoutUid","createdAt","updatedAt")
SELECT n.id,s."uiLayoutUid",now(),now()
FROM "desktopRoutes" n JOIN "desktopRoutes" old ON old."schemaUid"='n3u0ryxmh0a' AND old."parentId"=n."parentId"
JOIN "desktopRoutesUiLayouts" s ON s."desktopRouteId"=old.id
JOIN "desktopRoutesUiLayouts" p ON p."desktopRouteId"=old."parentId" AND p."uiLayoutUid"=s."uiLayoutUid"
WHERE n."schemaUid" IN ('paperjrntab1','paperouttab1')
AND NOT EXISTS (SELECT FROM "desktopRoutesUiLayouts" x WHERE x."desktopRouteId"=n.id AND x."uiLayoutUid"=s."uiLayoutUid")
ON CONFLICT DO NOTHING;
COMMIT;
