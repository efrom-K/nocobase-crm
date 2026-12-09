-- Only the requests service may call these operations with its authenticated actor.
CREATE OR REPLACE FUNCTION public.crm_messenger_members(
  actor bigint, conversation bigint, recipients bigint[], title text
) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  target bigint := conversation;
  peer bigint := recipients[1];
BEGIN
  IF actor <= 0 OR cardinality(recipients) NOT BETWEEN 1 AND 100
    OR array_position(recipients, NULL) IS NOT NULL OR actor = ANY(recipients)
    OR EXISTS (SELECT FROM unnest(recipients) AS r(id)
      WHERE NOT EXISTS (SELECT FROM public.users u WHERE u.id = r.id AND u.username IS DISTINCT FROM 'mail-service'))
  THEN RAISE EXCEPTION 'Invalid messenger participants' USING ERRCODE = '22023';
  END IF;

  IF conversation IS NULL THEN
    IF cardinality(recipients) = 1 THEN
      PERFORM pg_advisory_xact_lock(hashtextextended(
        'crm-dm-' || least(actor, peer) || '-' || greatest(actor, peer), 0));
      SELECT c.id INTO target FROM public.chat_conversations c
      JOIN public.chat_conversation_members m ON m.conversation_id = c.id
      WHERE NOT c.is_group GROUP BY c.id
      HAVING array_agg(DISTINCT m.user_id ORDER BY m.user_id) =
        ARRAY[least(actor, peer), greatest(actor, peer)]
      ORDER BY c.id LIMIT 1;
      IF target IS NOT NULL THEN RETURN target; END IF;
    END IF;
    INSERT INTO public.chat_conversations (name, is_group, created_by_id, created_at)
    VALUES (CASE WHEN cardinality(recipients) > 1 THEN coalesce(nullif(title, ''), 'Группа') END,
      cardinality(recipients) > 1, actor, now())
    RETURNING id INTO target;
    INSERT INTO public.chat_conversation_members (conversation_id, user_id, joined_at) VALUES (target, actor, now());
  ELSE
    PERFORM FROM public.chat_conversations WHERE id = target FOR UPDATE;
    IF NOT FOUND OR NOT EXISTS (SELECT FROM public.chat_conversation_members
      WHERE conversation_id = target AND user_id = actor) THEN RETURN NULL;
    END IF;
    UPDATE public.chat_conversations SET is_group = true WHERE id = target AND NOT is_group;
  END IF;
  INSERT INTO public.chat_conversation_members (conversation_id, user_id, joined_at)
  SELECT target, r.id, now() FROM (SELECT DISTINCT unnest(recipients) AS id) r
  WHERE NOT EXISTS (SELECT FROM public.chat_conversation_members m
    WHERE m.conversation_id = target AND m.user_id = r.id);
  RETURN target;
END;
$$;

CREATE OR REPLACE FUNCTION public.crm_messenger_owns_attachment(actor bigint, file bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (SELECT FROM public.attachments WHERE id = file AND "createdById" = actor)
$$;

REVOKE ALL ON FUNCTION public.crm_messenger_members(bigint, bigint, bigint[], text),
  public.crm_messenger_owns_attachment(bigint, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_messenger_members(bigint, bigint, bigint[], text),
  public.crm_messenger_owns_attachment(bigint, bigint) TO crm_push_service;
