CREATE TABLE crm_accountant_objects (
  payment_route_id bigint PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_id bigint REFERENCES contract_objects(id) ON DELETE RESTRICT
);

LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE accountant_views ON COMMIT DROP AS
SELECT r.name AS collection, a.fields, a."scopeId"
FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'chief_accountant' AND a.name = 'view'
  AND r.name IN ('contract_objects','crm_floor_plans','crm_rooms','rental_contracts','forming_contracts','draft_contracts',
    'completed_contracts','contract_addendums','contract_contacts','contract_history','contract_price_periods','completed_contract_closing_files');

DO $$
BEGIN
  IF (SELECT count(*) FROM accountant_views) <> 12 OR EXISTS (SELECT FROM accountant_views WHERE fields IS NULL OR fields = '[]')
    OR EXISTS (SELECT FROM "rolesUsers" WHERE "roleName" = 'object_accountant')
  THEN RAISE EXCEPTION 'Unexpected reference ACL or accountant profile already assigned'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources") + row_number() OVER (ORDER BY collection),
       now(), now(), 'main', 'object_accountant', collection, true
FROM accountant_views;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY r.id),
       now(), now(), r.id, 'view', a.fields, a."scopeId"
FROM accountant_views a JOIN "dataSourcesRolesResources" r
  ON r."dataSourceKey" = 'main' AND r."roleName" = 'object_accountant' AND r.name = a.collection;
