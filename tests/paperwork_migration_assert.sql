DO $$
BEGIN
 IF (SELECT count(*) FROM "desktopRoutes")<>4 OR (SELECT count(*) FROM "rolesDesktopRoutes")<>6 OR (SELECT count(*) FROM "flowModels")<>6 OR (SELECT count(*) FROM "flowModelTreePath")<>12 THEN RAISE EXCEPTION 'Unexpected migration counts';END IF;
 IF (SELECT title FROM "desktopRoutes" WHERE id=11)<>'Делопроизводство' OR NOT (SELECT "enableTabs" FROM "desktopRoutes" WHERE id=11) OR (SELECT title FROM "desktopRoutes" WHERE id=12)<>'Реестр договоров' THEN RAISE EXCEPTION 'Old route not preserved';END IF;
 IF EXISTS(SELECT FROM "rolesDesktopRoutes" WHERE "desktopRouteId" NOT IN (11,12) AND "roleName"<>'both') THEN RAISE EXCEPTION 'Expanded route grant';END IF;
 IF (SELECT count(*) FROM "flowModels" WHERE options::jsonb->>'use'='JSBlockModel' AND length(options::jsonb#>>'{stepParams,jsSettings,runJs,code}')>5000)<>2 THEN RAISE EXCEPTION 'New tab without deployed client';END IF;
 IF (SELECT array_agg(role_name) FROM crm_paperwork_global_roles) IS DISTINCT FROM ARRAY['global'] THEN RAISE EXCEPTION 'Invalid global scope projection';END IF;
END $$;

DO $$
BEGIN
 IF (SELECT count(*) FROM "desktopRoutesUiLayouts" WHERE "desktopRouteId" NOT IN (11,12))<>2 OR
 EXISTS(SELECT FROM "desktopRoutesUiLayouts" WHERE "desktopRouteId" NOT IN (11,12) AND "uiLayoutUid"<>'admin')
 THEN RAISE EXCEPTION 'Unexpected or missing registry tab layout association';END IF;
 IF (SELECT count(*) FROM "desktopRoutesUiLayouts" WHERE "desktopRouteId" IN (11,12))<>4
 THEN RAISE EXCEPTION 'Original layout was changed';END IF;
END $$;

DO $$
BEGIN
 IF (SELECT count(*) FROM "main_desktopRoutes_path")<>4 OR
 EXISTS(SELECT FROM "desktopRoutes" n LEFT JOIN "main_desktopRoutes_path" t ON t."nodePk"=n.id
 WHERE n."schemaUid" IN ('paperjrntab1','paperouttab1') AND
 (t.path IS DISTINCT FROM '/11/'||n.id::text OR t."rootPk" IS DISTINCT FROM 11))
 THEN RAISE EXCEPTION 'Missing or inconsistent new route materialized path'; END IF;
END $$;
