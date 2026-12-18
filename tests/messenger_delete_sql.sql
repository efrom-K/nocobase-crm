-- Synthetic PostgreSQL fixture; run only in a dedicated empty database.
CREATE ROLE crm_push_service;
CREATE ROLE synthetic_staff;
CREATE TABLE public.chat_conversation_members (conversation_id bigint, user_id bigint);
CREATE TABLE public.chat_messages (
  id bigint PRIMARY KEY, conversation_id bigint NOT NULL, author_id bigint NOT NULL,
  message text, attachment_id bigint, created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.chat_conversation_members VALUES (11,1),(11,2),(22,1);
CREATE TABLE public.chat_notifications (conversation_id bigint, text text, created_at timestamptz);
INSERT INTO public.chat_messages (id, conversation_id, author_id, message, attachment_id) VALUES
  (101,11,1,'Author one',51),(102,11,1,'Another message',NULL),
  (103,11,2,'A second author',52),(104,22,1,'A different chat',53);

INSERT INTO public.chat_notifications VALUES (11,'Author one',now()),(22,'Author one',now()),
  (11,'Another message',now()-interval '1 day'),(11,'A second author',now());
UPDATE public.chat_messages SET message = chr(160)||repeat('🎉',45)||' extra' WHERE id=102;
INSERT INTO public.chat_notifications VALUES (11,repeat('🎉',45),now());

\ir ../db/migrations/042_messenger_delete_own.sql

DO $$
BEGIN
  IF has_function_privilege('synthetic_staff','public.crm_messenger_delete_own(bigint,bigint,bigint[])','EXECUTE')
    OR has_table_privilege('synthetic_staff','public.crm_messenger_deletion_audit','SELECT')
    OR has_table_privilege('crm_push_service','public.crm_messenger_deletion_audit','UPDATE')
  THEN RAISE EXCEPTION 'Overbroad deletion privileges'; END IF;
END $$;

SET ROLE crm_push_service;
DO $$
BEGIN
  IF public.crm_messenger_delete_own(3,11,ARRAY[101]::bigint[]) IS NOT NULL
    OR public.crm_messenger_delete_own(2,11,ARRAY[101]::bigint[]) IS NOT NULL
    OR public.crm_messenger_delete_own(1,11,ARRAY[101,103]::bigint[]) IS NOT NULL
    OR public.crm_messenger_delete_own(1,11,ARRAY[101,104]::bigint[]) IS NOT NULL
    OR public.crm_messenger_delete_own(1,11,ARRAY[101,9999]::bigint[]) IS NOT NULL
  THEN RAISE EXCEPTION 'Unexpected permission'; END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF EXISTS(SELECT FROM public.crm_messenger_deletion_audit)
     OR (SELECT message FROM public.chat_messages WHERE id=101) <> 'Author one'
  THEN RAISE EXCEPTION 'Failed batch partially applied'; END IF;
END $$;

SET ROLE crm_push_service;
DO $$
BEGIN
  IF public.crm_messenger_delete_own(1,11,ARRAY[102,101,101]::bigint[]) <> '{"deleted":[101,102]}'::jsonb
    OR public.crm_messenger_delete_own(1,11,ARRAY[101,102]::bigint[]) <> '{"deleted":[101,102]}'::jsonb
  THEN RAISE EXCEPTION 'Delete or retry failed'; END IF;
  IF public.crm_messenger_deleted_ids(2,11,ARRAY[104,101,101]::bigint[]) <> '[101]'::jsonb
    OR public.crm_messenger_deleted_ids(3,11,ARRAY[101]::bigint[]) <> '[]'::jsonb
    OR public.crm_messenger_deleted_ids(1,22,ARRAY[101]::bigint[]) <> '[]'::jsonb
  THEN RAISE EXCEPTION 'Deleted status escaped membership or conversation'; END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF (SELECT count(*) FROM public.chat_notifications WHERE conversation_id=11 AND text='Сообщение') <> 2
     OR (SELECT count(*) FROM public.chat_notifications WHERE conversation_id=22 AND text='Author one') <> 1
     OR (SELECT count(*) FROM public.chat_notifications WHERE conversation_id=11 AND text='Another message') <> 1
  THEN RAISE EXCEPTION 'Legacy notification preview scrub did not preserve scope'; END IF;
  IF (SELECT count(*) FROM public.chat_messages WHERE message='::deleted:' AND attachment_id IS NULL) <> 2
     OR (SELECT count(*) FROM public.crm_messenger_deletion_audit) <> 2
     OR (SELECT attachment_id FROM public.crm_messenger_deletion_audit WHERE message_id=101) IS DISTINCT FROM 51
     OR (SELECT attachment_id FROM public.chat_messages WHERE id=103) IS DISTINCT FROM 52
     OR (SELECT message FROM public.chat_messages WHERE id=104) <> 'A different chat'
  THEN RAISE EXCEPTION 'Tombstone or audit did not preserve scope'; END IF;
END $$;

-- Disabling the endpoint leaves all messages accessible to an older service,
-- but previously removed content never reappears. Roll back this fixture step.
BEGIN;
DROP FUNCTION public.crm_messenger_delete_own(bigint,bigint,bigint[]);
DO $$
BEGIN
  IF to_regprocedure('public.crm_messenger_delete_own(bigint,bigint,bigint[])') IS NOT NULL
     OR (SELECT count(*) FROM public.chat_messages WHERE message='::deleted:') <> 2
     OR (SELECT count(*) FROM public.crm_messenger_deletion_audit) <> 2
  THEN RAISE EXCEPTION 'Disabling deletion altered history'; END IF;
END $$;
ROLLBACK;

-- Run both additive migrations against the same isolated PostgreSQL snapshot.
CREATE TABLE public.users (id bigint PRIMARY KEY);
INSERT INTO public.users VALUES (1),(2),(3);
\ir ../db/migrations/043_messenger_reactions.sql
\ir ../db/migrations/043_messenger_reactions.sql
DO $$
BEGIN
  IF has_table_privilege('crm_push_service','public.crm_messenger_reactions','SELECT')
     OR has_function_privilege('synthetic_staff','public.crm_messenger_reaction_set(bigint,bigint,bigint,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Reaction privileges leak direct storage'; END IF;
END $$;
SET ROLE crm_push_service;
DO $$
DECLARE
  one jsonb := '{"mine":"👍","counts":[{"emoji":"👍","count":1}]}'::jsonb;
BEGIN
  IF public.crm_messenger_reaction_set(1,11,101,'👍') IS NOT NULL
     OR public.crm_messenger_reaction_set(3,11,103,'👍') IS NOT NULL
     OR public.crm_messenger_reaction_set(1,22,103,'👍') IS NOT NULL
  THEN RAISE EXCEPTION 'Reaction escaped accessible live messages'; END IF;
  IF public.crm_messenger_reaction_set(1,11,103,'👍') IS DISTINCT FROM one
  THEN RAISE EXCEPTION 'First reaction was not saved'; END IF;
  IF public.crm_messenger_reaction_set(1,11,103,'👍') IS DISTINCT FROM one
  THEN RAISE EXCEPTION 'Reaction lost idempotence'; END IF;
  IF public.crm_messenger_reaction_state(2,11,ARRAY[103]::bigint[]) IS DISTINCT FROM '{"103":{"mine":null,"counts":[{"emoji":"👍","count":1}]}}'::jsonb
  THEN RAISE EXCEPTION 'Reaction leaked another actor'; END IF;
  IF public.crm_messenger_reaction_set(2,11,103,'👍') IS DISTINCT FROM '{"mine":"👍","counts":[{"emoji":"👍","count":2}]}'::jsonb
  THEN RAISE EXCEPTION 'Two-user reaction totals are incorrect'; END IF;
  IF public.crm_messenger_reaction_set(2,11,103,NULL) IS DISTINCT FROM '{"mine":null,"counts":[{"emoji":"👍","count":1}]}'::jsonb
  THEN RAISE EXCEPTION 'Removing a reaction erased another actor'; END IF;
  IF public.crm_messenger_delete_own(2,11,ARRAY[103]::bigint[]) IS DISTINCT FROM '{"deleted":[103]}'::jsonb
  THEN RAISE EXCEPTION 'Author could not delete own message'; END IF;
  IF public.crm_messenger_reaction_state(1,11,ARRAY[103]::bigint[]) IS DISTINCT FROM '{}'::jsonb
  THEN RAISE EXCEPTION 'Deleting a message did not hide reactions'; END IF;
END $$;
RESET ROLE;
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.crm_messenger_reactions)
     OR (SELECT COUNT(*) FROM public.crm_messenger_deletion_audit) <> 3
  THEN RAISE EXCEPTION 'Tombstone did not remove reactions or preserve audit'; END IF;
END $$;
