-- Ordinary task creation is independent of the read-only register/workspace mode.
-- Preserve every existing view scope and existing create action. Never grant
-- guest/service roles, generic write privileges or task update/delete.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  target record;
  allowed jsonb := '["title","description","kind","urgency","due_date","status","due_moved","executor_id","executor_name","controller_id","controller_name","author_id","author_name","object_name","contract_id","employee_id","source","observers"]';
BEGIN
  FOR target IN SELECT r.id,r."roleName" AS name FROM "dataSourcesRolesResources" r
    WHERE r."dataSourceKey"='main' AND r.name='crm_tasks' AND r."usingActionsConfig"
      AND r."roleName" IN ('staff_basic','object_manager','chief_manager','object_accountant',
        'chief_accountant','document_clerk','property_agency','financial_accounting','it_staff',
        'company_director','company_director_readonly','crm_readonly','hr','aho','crm_test',
        'accounting_dept','legal_dept','rental_dept','n_safina_clerk','member','requests_control')
      AND EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId"=r.id AND a.name='view')
  LOOP
    IF (SELECT count(*) FROM "dataSourcesRolesResources" r WHERE r."dataSourceKey"='main' AND r.name='crm_tasks'
        AND r."roleName"=target.name) <> 1
        OR (SELECT count(*) FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=target.id AND name='view') <> 1
      THEN RAISE EXCEPTION 'Ambiguous task ACL for %',target.name; END IF;
    IF NOT EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=target.id AND name='create') THEN
      INSERT INTO "dataSourcesRolesResourcesActions" (id,"createdAt","updatedAt","rolesResourceId",name,fields)
        VALUES ((SELECT coalesce(max(id),0)+1 FROM "dataSourcesRolesResourcesActions"),now(),now(),target.id,'create',allowed);
    END IF;
  END LOOP;
END $$;
