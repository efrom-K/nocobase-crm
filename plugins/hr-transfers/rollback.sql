-- Preserve the audit ledger, including any events recorded after activation.
DROP TRIGGER IF EXISTS kn_hr_employee_history_trg ON crm_employees;
DROP TRIGGER IF EXISTS kn_hr_private_history_trg ON crm_hr_private;
DROP FUNCTION IF EXISTS kn_hr_employee_history_record();
