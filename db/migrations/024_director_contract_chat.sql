-- Allow directors to read correspondence for contracts visible to their role.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT coalesce(last_resource.id, 0) + 1, now(), now(), 'main', 'company_director', 'contract_chat_messages', true
FROM (SELECT max(id) AS id FROM "dataSourcesRolesResources") last_resource
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources"
  WHERE "dataSourceKey" = 'main' AND "roleName" = 'company_director' AND name = 'contract_chat_messages'
)
AND EXISTS (
  SELECT FROM "dataSourcesRolesResources"
  WHERE "dataSourceKey" = 'main' AND "roleName" = 'company_director' AND name = 'rental_contracts'
);

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) + 1 FROM "dataSourcesRolesResourcesActions"),
       now(), now(), r.id, 'view',
       '["id","message","contract_id","author_id","created_at","owner_contract_id","source","attachment_id","author","attachment"]',
       s.id
FROM "dataSourcesRolesResources" r
JOIN "dataSourcesRolesResourcesScopes" s ON s."dataSourceKey" = r."dataSourceKey" AND s.key = 'all' AND s."resourceName" IS NULL
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'company_director' AND r.name = 'contract_chat_messages'
  AND NOT EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId" = r.id AND a.name = 'view');
