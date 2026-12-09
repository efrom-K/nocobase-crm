-- The request service enforces the director-only close action before updating these fields.
DO $$
DECLARE changed integer;
BEGIN
  UPDATE "dataSourcesRolesResourcesActions" a
  SET fields = (
    SELECT json_agg(field ORDER BY field)
    FROM (
      SELECT json_array_elements_text(a.fields::json) AS field
      UNION
      SELECT unnest(ARRAY['status','closed_at','done_at','wait_reason'])
    ) added
  ), "updatedAt" = now()
  FROM "dataSourcesRolesResources" r
  WHERE r.id = a."rolesResourceId"
    AND r."roleName" = 'requests_service'
    AND r."dataSourceKey" = 'main'
    AND r.name = 'crm_tasks'
    AND a.name = 'update'
    AND a.fields IS NOT NULL;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Expected one task service update grant, found %', changed;
  END IF;
END $$;
