-- Copy the chief manager's contract fields while keeping each object manager's
-- existing assignment scope and view-only actions.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  updated integer;
BEGIN
  UPDATE "dataSourcesRolesResourcesActions" target
  SET fields = reference.fields, "updatedAt" = now()
  FROM "dataSourcesRolesResources" own
  JOIN "dataSourcesRolesResources" chief
    ON chief."dataSourceKey" = own."dataSourceKey" AND chief.name = own.name
  JOIN "dataSourcesRolesResourcesActions" reference
    ON reference."rolesResourceId" = chief.id AND reference.name = 'view'
  JOIN "dataSourcesRolesResourcesScopes" scope
    ON scope."dataSourceKey" = chief."dataSourceKey" AND scope.key = 'manager_registry_' || chief.name
  WHERE own."dataSourceKey" = 'main' AND own."roleName" = 'object_manager'
    AND chief."roleName" = 'chief_manager'
    AND own.name IN ('rental_contracts', 'forming_contracts', 'draft_contracts', 'completed_contracts')
    AND target."rolesResourceId" = own.id AND target.name = 'view' AND target."scopeId" = scope.id
    AND reference.fields IS NOT NULL AND jsonb_array_length(reference.fields) > 0;
  GET DIAGNOSTICS updated = ROW_COUNT;
  IF updated <> 4 THEN
    RAISE EXCEPTION 'Unexpected manager contract ACL count: %', updated;
  END IF;
END $$;
