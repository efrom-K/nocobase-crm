-- Copy director routes and view scopes. Grant membership separately after deployment.
INSERT INTO roles ("createdAt", "updatedAt", name, title, strategy, "allowConfigure", "allowNewMenu")
SELECT now(), now(), 'company_director_readonly', 'Директор / Только чтение', '{"actions":[]}', false, false
FROM roles WHERE name = 'company_director';

INSERT INTO "dataSourcesRoles" (id, "roleName", strategy, "dataSourceKey")
VALUES (md5(gen_random_uuid()::text), 'company_director_readonly', '{"actions":[]}', 'main');

INSERT INTO "rolesDesktopRoutes" ("createdAt", "updatedAt", "roleName", "desktopRouteId")
SELECT now(), now(), 'company_director_readonly', "desktopRouteId"
FROM "rolesDesktopRoutes" WHERE "roleName" = 'company_director';

LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE director_views ON COMMIT DROP AS
SELECT r.name AS collection, a.fields, a."scopeId"
FROM "dataSourcesRolesResources" r
JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'company_director' AND a.name = 'view';

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM director_views WHERE collection = 'rental_contracts')
    OR EXISTS (SELECT FROM director_views WHERE fields IS NULL OR fields = '[]')
    OR EXISTS (SELECT FROM director_views GROUP BY collection HAVING count(*) <> 1) THEN
    RAISE EXCEPTION 'Director view ACL is missing, ambiguous or has no explicit field list.';
  END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources") + row_number() OVER (ORDER BY collection),
       now(), now(), 'main', 'company_director_readonly', collection, true
FROM director_views;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY r.id),
       now(), now(), r.id, 'view', a.fields, a."scopeId"
FROM director_views a JOIN "dataSourcesRolesResources" r
  ON r."dataSourceKey" = 'main' AND r."roleName" = 'company_director_readonly' AND r.name = a.collection;
