-- Keep the clerk's view and task permissions. Add writes only to contract records.
INSERT INTO roles ("createdAt", "updatedAt", name, title, strategy, "allowConfigure", "allowNewMenu")
VALUES (now(), now(), 'contract_editor', 'Делопроизводство — редактор договоров', '{"actions":[]}', false, false);

INSERT INTO "dataSourcesRoles" (id, "roleName", strategy, "dataSourceKey")
VALUES (md5(gen_random_uuid()::text), 'contract_editor', '{"actions":[]}', 'main');

INSERT INTO "rolesDesktopRoutes" ("createdAt", "updatedAt", "roleName", "desktopRouteId")
SELECT now(), now(), 'contract_editor', "desktopRouteId"
FROM "rolesDesktopRoutes" WHERE "roleName" = 'document_clerk';

LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE editor_grants ON COMMIT DROP AS
SELECT r.name AS collection, a.name AS action, a.fields, a."scopeId"
FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'document_clerk';

INSERT INTO editor_grants (collection, action, fields, "scopeId")
SELECT g.collection, write_action, (
  SELECT json_agg(field ORDER BY field)
  FROM json_array_elements_text(g.fields::json) AS f(field)
  WHERE field NOT IN ('id','createdAt','updatedAt','createdById','updatedById','closed_at','archived_at','closure_state')
), g."scopeId"
FROM editor_grants g CROSS JOIN unnest(ARRAY['create','update']) AS write_action
WHERE g.action = 'view'
  AND g.collection IN ('rental_contracts','forming_contracts','draft_contracts','completed_contracts',
    'contract_addendums','contract_contacts','contract_price_periods','contract_history');

DO $$
BEGIN
  IF (SELECT count(*) FROM editor_grants WHERE action IN ('create','update')
      AND collection IN ('rental_contracts','forming_contracts','draft_contracts','completed_contracts',
        'contract_addendums','contract_contacts','contract_price_periods','contract_history')) <> 16
    OR EXISTS (SELECT FROM editor_grants WHERE fields IS NULL OR fields = '[]')
  THEN RAISE EXCEPTION 'Missing explicit contract editor permissions'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources") + row_number() OVER (ORDER BY collection),
       now(), now(), 'main', 'contract_editor', collection, true
FROM (SELECT DISTINCT collection FROM editor_grants) resources;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY r.id, g.action),
       now(), now(), r.id, g.action, g.fields, g."scopeId"
FROM editor_grants g JOIN "dataSourcesRolesResources" r
  ON r."dataSourceKey" = 'main' AND r."roleName" = 'contract_editor' AND r.name = g.collection;
