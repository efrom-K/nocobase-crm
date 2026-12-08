-- Stage role profiles with a closed default strategy. Apply in one transaction
-- before granting any membership. Existing roles and memberships are preserved.
CREATE TEMP TABLE staged_staff_roles ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('staff_basic', 'Сотрудник — базовый', ARRAY[]::text[]),
  ('object_manager', 'Управляющий', ARRAY['dashpage01','hometabmgr1','b5znz7yxpy3','contractcard1','j3a32zo1jzo']),
  ('chief_manager', 'Главный управляющий', ARRAY['dashpage01','hometabmgr1','b5znz7yxpy3','contractcard1','j3a32zo1jzo']),
  ('object_accountant', 'Бухгалтер', ARRAY['dashpage01','hometabmgr1','b5znz7yxpy3','contractcard1','j3a32zo1jzo']),
  ('chief_accountant', 'Главный бухгалтер', ARRAY['dashpage01','dashtabs01','b5znz7yxpy3','contractcard1','j3a32zo1jzo']),
  ('document_clerk', 'Делопроизводство', ARRAY['dashpage01','dashtabs01','b5znz7yxpy3','contractcard1','j3a32zo1jzo']),
  ('property_agency', 'Агентство недвижимости', ARRAY['dashpage01','dashtabs01','b5znz7yxpy3','contractcard1','j3a32zo1jzo']),
  ('financial_accounting', 'Финансовый учёт', ARRAY['dashpage01','dashtabs01','b5znz7yxpy3','contractcard1','j3a32zo1jzo']),
  ('it_staff', 'IT', ARRAY['dashpage01','hometabit01']),
  ('company_director', 'Директор', ARRAY['dashpage01','dashtabs01','ceotab01','hometabmgr1','hometabit01',
    'hometabhr01','hometabaho1','hrdash01','ahodash01','b5znz7yxpy3','contractcard1','j3a32zo1jzo'])
) AS profile(name, title, pages);

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM roles r JOIN staged_staff_roles p USING (name)
  ) THEN
    RAISE EXCEPTION 'At least one staged role already exists. Review the current ACL before applying again.';
  END IF;
  IF EXISTS (
    SELECT FROM (
      SELECT unnest(pages) AS uid FROM staged_staff_roles
      UNION
      SELECT unnest(ARRAY['tskpage01','hrpage01','payreqpage1','calpage01','vaultpage01','mailpage01','msgspage01'])
    ) requested
    LEFT JOIN "desktopRoutes" d ON d."schemaUid" = requested.uid
    GROUP BY requested.uid HAVING count(d.id) <> 1
  ) THEN
    RAISE EXCEPTION 'A required desktop route is missing or ambiguous.';
  END IF;
END $$;

INSERT INTO roles ("createdAt", "updatedAt", name, title, strategy, "allowConfigure", "allowNewMenu")
SELECT now(), now(), name, title, '{"actions":[]}', false, false FROM staged_staff_roles;

INSERT INTO "dataSourcesRoles" (id, "roleName", strategy, "dataSourceKey")
SELECT md5(gen_random_uuid()::text),
       name, '{"actions":[]}', 'main'
FROM staged_staff_roles;

INSERT INTO "rolesDesktopRoutes" ("createdAt", "updatedAt", "roleName", "desktopRouteId")
SELECT now(), now(), p.name, d.id
FROM staged_staff_roles p CROSS JOIN "desktopRoutes" d
LEFT JOIN "desktopRoutes" parent ON parent.id = d."parentId"
WHERE d."schemaUid" = ANY(p.pages || ARRAY['tskpage01','hrpage01','payreqpage1','calpage01','vaultpage01','mailpage01','msgspage01'])
   OR (
      parent."schemaUid" <> 'dashpage01'
      AND parent."schemaUid" = ANY(p.pages || ARRAY['tskpage01','hrpage01','payreqpage1','calpage01','vaultpage01','mailpage01','msgspage01'])
   );

-- Keep the existing participant and observer filters for tasks. The directory
-- grants only the same work fields that ordinary employees see today.
CREATE TEMP TABLE staged_staff_data ON COMMIT DROP AS
SELECT p.name AS role_name, r.name AS collection, a.name AS action, a.fields, a."scopeId"
FROM staged_staff_roles p CROSS JOIN "dataSourcesRolesResources" r
JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'crm_test'
  AND r.name IN ('crm_departments','crm_employees','crm_legal_entities','crm_tasks','crm_task_events')
  AND (p.name <> 'company_director' OR a.name = 'view')
UNION ALL
SELECT p.name, r.name, a.name, a.fields, a."scopeId"
FROM staged_staff_roles p CROSS JOIN "dataSourcesRolesResources" r
JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId" = r.id
WHERE p.name IN ('chief_manager','chief_accountant','document_clerk','property_agency','financial_accounting','company_director')
  AND r."dataSourceKey" = 'main' AND r."roleName" = 'n_safina_clerk' AND a.name = 'view'
  AND r.name IN ('rental_contracts','forming_contracts','completed_contracts','draft_contracts',
    'contract_addendums','contract_contacts','contract_history','contract_price_periods','completed_contract_closing_files',
    'contract_objects','crm_floor_plans','crm_rooms','object_requests','request_approvals','request_events');

DO $$
BEGIN
  IF EXISTS (SELECT FROM staged_staff_data WHERE fields IS NULL OR fields = '[]')
    OR EXISTS (SELECT FROM staged_staff_data GROUP BY role_name, collection, action HAVING count(*) <> 1)
    OR (SELECT count(*) FROM staged_staff_data WHERE collection IN ('crm_departments','crm_employees','crm_tasks')
       AND action = 'view') <> (SELECT count(*) * 3 FROM staged_staff_roles)
    OR (SELECT count(*) FROM staged_staff_data
        WHERE collection IN ('rental_contracts','forming_contracts','completed_contracts','draft_contracts')
          AND action = 'view') <> 24 THEN
    RAISE EXCEPTION 'Reference ACL is missing, ambiguous or has no explicit field list.';
  END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources")
       + row_number() OVER (ORDER BY role_name, collection), now(), now(), 'main', role_name, collection, true
FROM (SELECT DISTINCT role_name, collection FROM staged_staff_data) resources;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields, "scopeId")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions")
       + row_number() OVER (ORDER BY r.id, a.action), now(), now(), r.id, a.action, a.fields, a."scopeId"
FROM staged_staff_data a JOIN "dataSourcesRolesResources" r
  ON r."dataSourceKey" = 'main' AND r."roleName" = a.role_name AND r.name = a.collection;
