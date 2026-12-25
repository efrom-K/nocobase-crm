-- Director's ordinary operating dashboard actions. Do not copy department roles,
-- fallback strategies, data scopes, settings, attachments or destructive actions.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE director_operating_fields ON COMMIT DROP AS
SELECT collection, action, to_jsonb(string_to_array(fields, ' ')) AS fields
FROM (VALUES
 ('contract_objects', 'update', 'total_area'),
 ('crm_it_work', 'create', 'title kind status work_on affected summary'),
 ('crm_it_work', 'update', 'title kind status work_on affected summary'),
 ('crm_aho_routines', 'create', 'title period day next_on link active note'),
 ('crm_aho_routines', 'update', 'title period day next_on link active note last_done_on'),
 ('crm_aho_fire', 'create', 'object_name tenant legal_entity_id issued_on deadline_on status fixed_on issues note'),
 ('crm_aho_fire', 'update', 'object_name tenant legal_entity_id issued_on deadline_on status fixed_on issues note'),
 ('crm_aho_mail', 'create', 'kind reg_on subject counterparty object_name legal_entity_id number method track status due_on note'),
 ('crm_aho_mail', 'update', 'kind reg_on subject counterparty object_name legal_entity_id number method track status due_on note'),
 ('crm_aho_cars', 'create', 'name plate owner driver active note'),
 ('crm_aho_cars', 'update', 'name plate owner driver active note')
) AS grants(collection, action, fields);

CREATE TEMP TABLE director_floor_fields ON COMMIT DROP AS
SELECT collection, to_jsonb(string_to_array(old_fields, ' ')) AS old_fields,
       to_jsonb(string_to_array(new_fields, ' ')) AS new_fields
FROM (VALUES
 ('crm_floor_plans', 'building drawing', 'bg_opacity bg_url building drawing height_m id object_id schematic sort title width_m'),
 ('crm_rooms', 'poly', 'area_sqm code contract_id h heating id kind object_id plan_id poly purpose title w x y')
) AS fields(collection, old_fields, new_fields);

DO $$
BEGIN
 IF (SELECT count(*) FROM roles WHERE name='company_director' AND strategy::jsonb->'actions'='[]'::jsonb
     AND NOT "allowConfigure" AND NOT "allowNewMenu") <> 1
 OR (SELECT count(*) FROM "dataSourcesRoles" WHERE "dataSourceKey"='main' AND "roleName"='company_director'
     AND strategy::jsonb->'actions'='[]'::jsonb) <> 1
 OR EXISTS (
   SELECT FROM director_operating_fields g
   WHERE (SELECT count(*) FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id
          WHERE r."dataSourceKey"='main' AND r."roleName"='company_director' AND r.name=g.collection
            AND r."usingActionsConfig" AND a.name='view' AND a."scopeId" IS NULL AND a.fields::jsonb @> g.fields) <> 1
      OR EXISTS (SELECT FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id
                 WHERE r."dataSourceKey"='main' AND r."roleName"='company_director' AND r.name=g.collection AND a.name=g.action)
 ) OR EXISTS (
   SELECT FROM director_floor_fields f
   WHERE (SELECT count(*) FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id
          WHERE r."dataSourceKey"='main' AND r."roleName"='company_director' AND r.name=f.collection
            AND r."usingActionsConfig" AND a.name='view' AND a."scopeId" IS NULL AND a.fields::jsonb=f.old_fields) <> 1
      OR (SELECT count(*) FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id
          WHERE r."dataSourceKey"='main' AND r."roleName"='object_manager' AND r.name=f.collection AND a.name='view'
            AND a.fields::jsonb @> f.new_fields AND a.fields::jsonb <@ f.new_fields) <> 1
 ) THEN RAISE EXCEPTION 'Unexpected director operating resource or role ACL; refusing to expand access'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields)
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY r.id, g.action),
       now(), now(), r.id, g.action, g.fields
FROM director_operating_fields g
JOIN "dataSourcesRolesResources" r ON r."dataSourceKey"='main' AND r."roleName"='company_director' AND r.name=g.collection;

UPDATE "dataSourcesRolesResourcesActions" a SET fields=f.new_fields, "updatedAt"=now()
FROM "dataSourcesRolesResources" r JOIN director_floor_fields f ON f.collection=r.name
WHERE a."rolesResourceId"=r.id AND a.name='view' AND r."dataSourceKey"='main' AND r."roleName"='company_director';
