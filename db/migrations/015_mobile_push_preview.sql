BEGIN;

CREATE OR REPLACE VIEW public.crm_mobile_push_notices AS
SELECT id AS notice_id,
       "userId" AS user_id,
       "createdAt" AS created_at,
       "channelName" AS channel,
       CASE WHEN "channelName" = 'messenger' THEN title END AS sender,
       options ->> 'url' AS url,
       CASE WHEN "channelName" = 'messenger' THEN left(content, 160) END AS preview
FROM public."notificationInAppMessages"
WHERE status = 'unread';

GRANT SELECT ON public.crm_mobile_push_notices TO crm_push_reader;

COMMIT;
