-- Restore the previous clerk profile's access to the user's own vacation entries.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT coalesce(existing.id, 0) + 1, now(), now(), 'main', 'document_clerk', 'crm_vacations', true
FROM (SELECT max(id) AS id FROM "dataSourcesRolesResources") existing
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources"
  WHERE "dataSourceKey" = 'main' AND "roleName" = 'document_clerk' AND name = 'crm_vacations'
);

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) + 1 FROM "dataSourcesRolesResourcesActions"), now(), now(), target.id,
       'view', a.fields, a."scopeId"
FROM "dataSourcesRolesResources" target
JOIN "dataSourcesRolesResources" source ON source."dataSourceKey" = target."dataSourceKey" AND source.name = target.name
JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = source.id AND a.name = 'view'
WHERE target."dataSourceKey" = 'main' AND target."roleName" = 'document_clerk' AND target.name = 'crm_vacations'
  AND source."roleName" = 'n_safina_clerk' AND a."scopeId" IS NOT NULL AND a.fields IS NOT NULL
  AND NOT EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" existing WHERE existing."rolesResourceId" = target.id AND existing.name = 'view');
