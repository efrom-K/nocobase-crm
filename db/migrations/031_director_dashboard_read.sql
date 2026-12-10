-- The director sees operating dashboards. Keep personnel files, medical
-- records, recruiting records and application settings outside this grant.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE director_dashboard_fields ON COMMIT DROP AS
SELECT collection, to_jsonb(string_to_array(fields, ' ')) AS fields
FROM (VALUES
 ('crm_aho_articles', 'id name sort plan'),
 ('crm_aho_expenses', 'id updatedAt title article_id legal_entity_id object_name supplier invoice_no amount due_on status sub_id author_id sent_on approved_on approved_by decision_note paid_on docs_on handed_on note'),
 ('crm_aho_subs', 'id title article_id legal_entity_id amount period next_pay_on pay_note active note'),
 ('crm_aho_routines', 'id updatedAt title period day last_done_on next_on link active note'),
 ('crm_aho_poa', 'id updatedAt legal_entity_id number to_whom purpose issued_on valid_until status note'),
 ('crm_aho_fire', 'id object_name tenant legal_entity_id issued_on deadline_on issues status fixed_on note'),
 ('crm_aho_mail', 'id updatedAt kind reg_on number object_name legal_entity_id counterparty subject method track status due_on note'),
 ('crm_aho_cars', 'id name plate owner driver active note'),
 ('crm_aho_fines', 'id car_id issued_on uin amount discount_until paid_on note'),
 ('crm_skud_cards', 'id card skud_name skud_position employee_id manual ignore skud_group'),
 ('crm_skud_events', 'id day time card kind'),
 ('crm_skud_marks', 'id employee_id day time comment excused remote'),
 ('crm_vacations', 'id employee_id kind start_date end_date days status in_schedule'),
 ('crm_safety', 'id employee_id area kind done_on next_on'),
 ('crm_sout', 'id workplace legal_entity_id assessed_on next_on'),
 ('crm_hr_events', 'id title kind event_date place'),
 ('crm_vacancies', 'id title legal_entity_id department object_name status opened_on due_on closed_on')
) AS grant_fields(collection, fields);

DO $$
BEGIN
 IF EXISTS (
   SELECT FROM director_dashboard_fields d
   CROSS JOIN LATERAL jsonb_array_elements_text(d.fields) f(field_name)
   WHERE NOT EXISTS (SELECT FROM information_schema.columns c
     WHERE c.table_schema = 'public' AND c.table_name = d.collection AND c.column_name = f.field_name)
 ) OR EXISTS (
   SELECT FROM director_dashboard_fields d JOIN "dataSourcesRolesResources" r ON r.name = d.collection
   WHERE r."dataSourceKey" = 'main' AND r."roleName" = 'company_director'
 ) THEN RAISE EXCEPTION 'Unexpected director dashboard ACL or schema'; END IF;
END $$;

INSERT INTO "dataSourcesRolesResources" (id, "createdAt", "updatedAt", "dataSourceKey", "roleName", name, "usingActionsConfig")
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResources") + row_number() OVER (ORDER BY collection),
       now(), now(), 'main', 'company_director', collection, true
FROM director_dashboard_fields;

INSERT INTO "dataSourcesRolesResourcesActions" (id, "createdAt", "updatedAt", "rolesResourceId", name, fields)
SELECT (SELECT coalesce(max(id), 0) FROM "dataSourcesRolesResourcesActions") + row_number() OVER (ORDER BY d.collection),
       now(), now(), r.id, 'view', d.fields
FROM director_dashboard_fields d
JOIN "dataSourcesRolesResources" r ON r."dataSourceKey" = 'main' AND r."roleName" = 'company_director' AND r.name = d.collection;
