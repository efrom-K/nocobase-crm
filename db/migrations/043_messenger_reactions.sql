BEGIN;

CREATE TABLE IF NOT EXISTS public.crm_messenger_reactions (
  message_id bigint NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (emoji IN ('👍','❤️','😂','😮','😢','🔥')),
  PRIMARY KEY (message_id, user_id)
);
REVOKE ALL ON TABLE public.crm_messenger_reactions FROM PUBLIC, crm_push_service;

-- Membership and message scope are checked in SQL, independently of request input
-- or the NocoBase projection. No actor IDs are returned, only the caller's choice.
CREATE OR REPLACE FUNCTION public.crm_messenger_reaction_state(actor bigint, conversation bigint, messages bigint[])
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT CASE WHEN actor > 0 AND conversation > 0 AND cardinality(messages) <= 500
    AND EXISTS (SELECT FROM public.chat_conversation_members cm WHERE cm.conversation_id = conversation AND cm.user_id = actor)
  THEN coalesce((
    SELECT jsonb_object_agg(message_id, jsonb_build_object('mine', mine, 'counts', counts))
    FROM (
      SELECT message_id, max(emoji) FILTER (WHERE own) AS mine,
        jsonb_agg(jsonb_build_object('emoji', emoji, 'count', total) ORDER BY emoji COLLATE "C") AS counts
      FROM (
        SELECT r.message_id, r.emoji, count(*) AS total, bool_or(r.user_id = actor) AS own
        FROM public.crm_messenger_reactions r
        JOIN public.chat_messages m ON m.id = r.message_id
        WHERE r.message_id = ANY(messages) AND m.conversation_id = conversation
          AND m.message IS DISTINCT FROM '::deleted:'
          AND EXISTS (SELECT FROM public.chat_conversation_members cm
            WHERE cm.conversation_id = conversation AND cm.user_id = r.user_id)
        GROUP BY r.message_id, r.emoji
      ) grouped
      GROUP BY message_id
    ) per_message
  ), '{}'::jsonb) ELSE NULL END;
$$;

CREATE OR REPLACE FUNCTION public.crm_messenger_reaction_set(actor bigint, conversation bigint, target bigint, choice text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  state jsonb;
BEGIN
  IF actor IS NULL OR actor <= 0 OR conversation IS NULL OR conversation <= 0 OR target IS NULL OR target <= 0
    OR (choice IS NOT NULL AND choice NOT IN ('👍','❤️','😂','😮','😢','🔥'))
  THEN RAISE EXCEPTION 'Invalid messenger reaction' USING ERRCODE = '22023';
  END IF;
  -- Same lock order as messenger delete: membership then message.
  PERFORM FROM public.chat_conversation_members WHERE conversation_id = conversation AND user_id = actor FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  PERFORM FROM public.chat_messages WHERE id = target AND conversation_id = conversation
    AND message IS DISTINCT FROM '::deleted:' FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF choice IS NULL THEN
    DELETE FROM public.crm_messenger_reactions WHERE message_id = target AND user_id = actor;
  ELSE
    INSERT INTO public.crm_messenger_reactions AS current (message_id, user_id, emoji)
    VALUES (target, actor, choice) ON CONFLICT (message_id, user_id)
    DO UPDATE SET emoji = EXCLUDED.emoji WHERE current.emoji IS DISTINCT FROM EXCLUDED.emoji;
  END IF;
  state := public.crm_messenger_reaction_state(actor, conversation, ARRAY[target]);
  IF state IS NULL THEN RETURN NULL; END IF;
  RETURN coalesce(state -> target::text, '{"mine":null,"counts":[]}'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.crm_messenger_reaction_clear_tombstone()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  DELETE FROM public.crm_messenger_reactions WHERE message_id = NEW.id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_messenger_reaction_clear_tombstone ON public.chat_messages;
CREATE TRIGGER crm_messenger_reaction_clear_tombstone AFTER UPDATE OF message ON public.chat_messages
FOR EACH ROW WHEN (NEW.message = '::deleted:' AND OLD.message IS DISTINCT FROM NEW.message)
EXECUTE FUNCTION public.crm_messenger_reaction_clear_tombstone();

REVOKE ALL ON FUNCTION public.crm_messenger_reaction_clear_tombstone() FROM PUBLIC, crm_push_service;
REVOKE ALL ON FUNCTION public.crm_messenger_reaction_state(bigint,bigint,bigint[]),
  public.crm_messenger_reaction_set(bigint,bigint,bigint,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_messenger_reaction_state(bigint,bigint,bigint[]),
  public.crm_messenger_reaction_set(bigint,bigint,bigint,text) TO crm_push_service;
COMMIT;
