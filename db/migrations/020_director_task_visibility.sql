-- Give directors visibility of every task and its timeline. Status changes use the task service.
DO $$
DECLARE changed integer;
BEGIN
  UPDATE "dataSourcesRolesResourcesActions" a
  SET "scopeId" = NULL, "updatedAt" = now()
  FROM "dataSourcesRolesResources" r
  WHERE r.id = a."rolesResourceId"
    AND r."roleName" = 'company_director'
    AND r."dataSourceKey" = 'main'
    AND r.name IN ('crm_tasks', 'crm_task_events')
    AND a.name = 'view';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 2 THEN
    RAISE EXCEPTION 'Expected two director task visibility grants, found %', changed;
  END IF;
END $$;
