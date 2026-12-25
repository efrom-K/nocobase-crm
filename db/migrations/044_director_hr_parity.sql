-- Company director: exact HR business resources only. No global strategy,
-- users, generic attachments, tasks, AHO, passwords, or other role changes.
-- Individual read-only user constraints remain in the native user-access guard.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE director_hr_fields ON COMMIT DROP AS
SELECT collection, to_jsonb(string_to_array(fields, ' ')) AS writable,
       to_jsonb(string_to_array(fields, ' ') || ARRAY['id'] || string_to_array(extra_view, ' ')) - '' AS readable
FROM (VALUES
 ('crm_employees', 'acts birthday contract_until department email employment_type extra_le_ids fired_on first_name full_name hired_on last_name legal_entity_id middle_name note object_name phone position pyrus_id rate sout_id started_on status vacation_days work_schedule', 'createdAt updatedAt user_id'),
 ('crm_departments', 'about head_employee_id name parent_name pyrus_id sort', 'createdAt updatedAt'),
 ('crm_legal_entities', 'address director egrul_checked_on inn kpp mil_check_on mil_office mil_plan_year name note ogrn sort', 'createdAt updatedAt'),
 ('crm_vacations', 'days employee_id end_date in_schedule kind note start_date status', 'createdAt updatedAt employee'),
 ('crm_safety', 'area doc done_on employee_id kind next_on note', 'createdAt updatedAt'),
 ('crm_sout', 'assessed_on card_no guarantees legal_entity_id next_on note work_class workplace', 'createdAt updatedAt'),
 ('crm_lna', 'acks approved_on kind legal_entity_id need_ack note number review_on title', 'createdAt updatedAt file file_id'),
 ('crm_hr_programs', 'description end_on kind note start_on title', 'createdAt updatedAt'),
 ('crm_hr_events', 'budget event_date kind note participants place title', 'createdAt updatedAt'),
 ('crm_hr_private', 'emergency employee_id file_docs inn mil_category mil_composition mil_fitness mil_note mil_office mil_rank mil_sent_on mil_special mil_status mil_ticket mil_vus motivation passport program_id reg_address snils wp_assessed_on wp_assessment wp_assessment_result wp_comm wp_consent_on wp_growth wp_reviewed_on wp_strengths wp_tasks', 'createdAt updatedAt'),
 ('crm_hr_files', 'doc entity note record_id', 'createdAt updatedAt file file_id'),
 ('crm_staff_positions', 'department legal_entity_id note position salary units', 'createdAt updatedAt'),
 ('crm_vacancies', 'closed_on department due_on duties legal_entity_id manager note object_name opened_on place position_id requirements salary schedule sources status title', 'createdAt updatedAt'),
 ('crm_candidates', 'comp_scores email employee_id full_name interview_on interview_time note offer_on offer_salary offer_salary_after phone probation rating reject_reason source stage start_on vacancy_id', 'createdAt updatedAt'),
 ('crm_le_owners', 'basis employee_id legal_entity_id note owner_inn owner_kind owner_le_id owner_name share_nominal share_pct since_on until_on', 'createdAt updatedAt'),
 ('crm_sick_leaves', 'document_no employee_id end_date leave_type note start_date', ''),
 ('crm_sick_leave_files', 'content name sick_leave_id', '')
) AS approved(collection, fields, extra_view);

DO $$
BEGIN
 IF (SELECT count(*) FROM roles WHERE name='company_director' AND coalesce(strategy::jsonb->'actions','[]'::jsonb)='[]'::jsonb AND NOT coalesce("allowConfigure",false) AND NOT coalesce("allowNewMenu",false)) <> 1
    OR (SELECT count(*) FROM director_hr_fields) <> 17
    OR EXISTS (SELECT 1 FROM director_hr_fields d CROSS JOIN LATERAL jsonb_array_elements_text(d.readable) x(field_name)
       WHERE NOT EXISTS (SELECT 1 FROM fields f WHERE f."collectionName"=d.collection AND f.name=x.field_name)
       AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema='public' AND c.table_name=d.collection AND c.column_name=x.field_name))
    OR EXISTS (SELECT 1 FROM director_hr_fields d JOIN "dataSourcesRolesResources" r ON r.name=d.collection AND r."dataSourceKey"='main' AND r."roleName"='company_director'
       WHERE r."usingActionsConfig" IS DISTINCT FROM true)
    OR EXISTS (SELECT 1 FROM director_hr_fields d JOIN "dataSourcesRolesResources" r ON r.name=d.collection AND r."dataSourceKey"='main' AND r."roleName"='company_director'
       JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id WHERE a."scopeId" IS NOT NULL OR a.name <> 'view')
 THEN RAISE EXCEPTION 'Unexpected role, fields or existing director HR action; review before migration'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id,"createdAt","updatedAt","dataSourceKey","roleName",name,"usingActionsConfig")
SELECT (SELECT coalesce(max(id),0) FROM "dataSourcesRolesResources")+row_number() OVER (ORDER BY d.collection),now(),now(),'main','company_director',d.collection,true
FROM director_hr_fields d
WHERE NOT EXISTS (SELECT 1 FROM "dataSourcesRolesResources" r WHERE r."dataSourceKey"='main' AND r."roleName"='company_director' AND r.name=d.collection);

-- Preserve existing view action IDs. Scope cannot silently expand: checked above.
UPDATE "dataSourcesRolesResourcesActions" a SET fields=d.readable, "updatedAt"=now()
FROM director_hr_fields d JOIN "dataSourcesRolesResources" r ON r.name=d.collection AND r."dataSourceKey"='main' AND r."roleName"='company_director'
WHERE a."rolesResourceId"=r.id AND a.name='view';

INSERT INTO "dataSourcesRolesResourcesActions" (id,"createdAt","updatedAt","rolesResourceId",name,fields)
SELECT (SELECT coalesce(max(id),0) FROM "dataSourcesRolesResourcesActions")+row_number() OVER (ORDER BY d.collection,x.action),now(),now(),r.id,x.action,
 CASE WHEN x.action IN ('view','destroy') THEN d.readable ELSE d.writable END
FROM director_hr_fields d JOIN "dataSourcesRolesResources" r ON r.name=d.collection AND r."dataSourceKey"='main' AND r."roleName"='company_director'
CROSS JOIN (VALUES('view'),('create'),('update'),('destroy')) x(action)
WHERE (d.collection <> 'crm_hr_files' OR x.action IN ('view','destroy'))
 AND NOT EXISTS (SELECT 1 FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId"=r.id AND a.name=x.action);

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM director_hr_fields d JOIN "dataSourcesRolesResources" r ON r.name=d.collection AND r."dataSourceKey"='main' AND r."roleName"='company_director' LEFT JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id GROUP BY d.collection HAVING count(a.id)<>CASE WHEN d.collection='crm_hr_files' THEN 2 ELSE 4 END OR count(DISTINCT a.name)<>CASE WHEN d.collection='crm_hr_files' THEN 2 ELSE 4 END)
 THEN RAISE EXCEPTION 'Director HR parity check failed'; END IF;
END $$;
