-- Messenger clients use requests-service, which scopes each query to the session user.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE chat_grants (resource text, action text, fields jsonb) ON COMMIT DROP;
INSERT INTO chat_grants VALUES
  ('chat_conversation_members', 'view', '["id","user_id","conversation_id","last_read_at","joined_at","conversation","user"]'),
  ('chat_conversation_members', 'update', '["last_read_at"]'),
  ('chat_messages', 'view', '["id","conversation_id","author_id","message","attachment_id","created_at","attachment","author"]'),
  ('chat_messages', 'create', '["conversation_id","author_id","message","attachment_id","created_at"]'),
  ('chat_folders', 'view', '["id","user_id","name","sort_order"]'),
  ('chat_folder_items', 'view', '["id","folder_id","conversation_id"]');

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources") + row_number() OVER (ORDER BY g.resource),
       now(), now(), 'main', 'requests_service', g.resource, true
FROM (SELECT DISTINCT resource FROM chat_grants) g
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResources" r WHERE r."dataSourceKey" = 'main'
    AND r."roleName" = 'requests_service' AND r.name = g.resource
);

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions")
       + row_number() OVER (ORDER BY r.id, g.action), now(), now(), r.id, g.action, g.fields, NULL
FROM chat_grants g
JOIN "dataSourcesRolesResources" r ON r."dataSourceKey" = 'main'
  AND r."roleName" = 'requests_service' AND r.name = g.resource
WHERE NOT EXISTS (
  SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId" = r.id AND a.name = g.action
);
