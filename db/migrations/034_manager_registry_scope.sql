-- NocoBase applies the view scope to both collection lists and individual records.
-- Reuse the live object assignment; an unassigned account matches no records.
LOCK TABLE fields, "dataSourcesRolesResources", "dataSourcesRolesResourcesActions",
  "dataSourcesRolesResourcesScopes" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE manager_registry_collections (name text PRIMARY KEY, field_key text) ON COMMIT DROP;
INSERT INTO manager_registry_collections VALUES
  ('rental_contracts', 'cmgrobjrent'),
  ('forming_contracts', 'cmgrobjform'),
  ('draft_contracts', 'cmgrobjdrft'),
  ('completed_contracts', 'cmgrobjarch'),
  ('contract_objects', NULL);

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM "dataSourcesRolesResources" r JOIN manager_registry_collections c USING (name)
    WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'object_manager'
  ) OR EXISTS (
    SELECT FROM "rolesUsers" WHERE "roleName" = 'object_manager'
  ) THEN
    RAISE EXCEPTION 'Object manager ACL already configured or assigned';
  END IF;
END $$;

INSERT INTO fields (key, name, type, interface, "collectionName", options)
SELECT field_key, 'crm_assigned_object', 'belongsTo', 'm2o', name,
       '{"target":"contract_objects","foreignKey":"object_id","targetKey":"id","constraints":false}'::json
FROM manager_registry_collections WHERE field_key IS NOT NULL;

INSERT INTO "dataSourcesRolesResourcesScopes" (id, "createdAt", "updatedAt", key, "dataSourceKey", name, "resourceName", scope)
SELECT (SELECT max(id) FROM "dataSourcesRolesResourcesScopes") + row_number() OVER (ORDER BY name),
       now(), now(), 'manager_registry_' || name, 'main', 'Назначенные объекты', name,
       json_build_object('$or', (
         SELECT json_agg(CASE WHEN field_key IS NULL THEN predicate
                              ELSE json_build_object('crm_assigned_object', predicate) END)
         FROM (VALUES
           ('{"manager_user_id":{"$eq":"{{ ctx.state.currentUser.id }}"}}'::json),
           ('{"senior_user_id":{"$eq":"{{ ctx.state.currentUser.id }}"}}'::json)
         ) assignment(predicate)
       ))
FROM manager_registry_collections;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT max(id) FROM "dataSourcesRolesResources") + row_number() OVER (ORDER BY name),
       now(), now(), 'main', 'object_manager', name, true
FROM manager_registry_collections;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT max(id) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY r.id),
       now(), now(), r.id, 'view',
       CASE WHEN r.name = 'contract_objects'
         THEN '["id","name","total_area","manager_name","senior_name","map_location"]'::jsonb
         ELSE '["id","object_id","object_name","object_kind","contract_number","tenant_name","tenant_type","area_sqm","actual_start_date","date_signed","end_date","termination_date","purpose"]'::jsonb
         || CASE r.name
           WHEN 'rental_contracts' THEN '["contract_status","status_auto_key","status_manual","rooms_list"]'::jsonb
           WHEN 'completed_contracts' THEN '["archived_at","closed_at","closure_state","rooms_list"]'::jsonb
           ELSE '["current_stage","is_quick"]'::jsonb
         END
       END, s.id
FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesScopes" s
  ON s."dataSourceKey" = r."dataSourceKey" AND s.key = 'manager_registry_' || r.name
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'object_manager';
