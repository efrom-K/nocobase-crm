-- Only the registry lookup service can read the DaData key.
CREATE VIEW public.crm_registry_dadata_token AS
SELECT value FROM public.app_settings WHERE name = 'dadata_token';
REVOKE ALL ON public.crm_registry_dadata_token FROM PUBLIC;
GRANT SELECT ON public.crm_registry_dadata_token TO crm_push_service;
GRANT SELECT (bik, bank_name, corr_account, city) ON public.bik_directory TO crm_push_service;
