BEGIN;

-- A tombstone stays in the conversation, so replies and cursors retain their
-- identity. Keep a restricted audit of the action and original attachment
-- link; never retain an extra copy of the deleted body or delete the file.
CREATE TABLE IF NOT EXISTS public.crm_messenger_deletion_audit (
  message_id bigint PRIMARY KEY,
  conversation_id bigint NOT NULL,
  author_id bigint NOT NULL,
  attachment_id bigint,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE public.crm_messenger_deletion_audit FROM PUBLIC, crm_push_service;

CREATE OR REPLACE FUNCTION public.crm_messenger_delete_own(
  actor bigint, conversation bigint, messages bigint[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  ids bigint[];
BEGIN
  IF actor IS NULL OR actor <= 0 OR conversation IS NULL OR conversation <= 0
    OR messages IS NULL OR cardinality(messages) NOT BETWEEN 1 AND 100
    OR EXISTS (SELECT FROM unnest(messages) AS m(id) WHERE m.id IS NULL OR m.id <= 0)
  THEN RAISE EXCEPTION 'Invalid message batch' USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(DISTINCT id ORDER BY id) INTO ids FROM unnest(messages) AS m(id);

  PERFORM FROM public.chat_conversation_members
    WHERE conversation_id = conversation AND user_id = actor FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  -- Only visible rows authored by this actor in this conversation may be
  -- considered. Lock in deterministic order before deciding the whole batch.
  IF cardinality(ids) <> (
    SELECT count(*) FROM (
      SELECT id FROM public.chat_messages
      WHERE id = ANY(ids) AND conversation_id = conversation AND author_id = actor
      ORDER BY id FOR UPDATE
    ) owned
  ) THEN RETURN NULL; END IF;

  INSERT INTO public.crm_messenger_deletion_audit (message_id, conversation_id, author_id, attachment_id)
  SELECT id, conversation_id, author_id, attachment_id FROM public.chat_messages
  WHERE id = ANY(ids) AND conversation_id = conversation AND author_id = actor
  ON CONFLICT (message_id) DO NOTHING;

  -- Old notification rows lack a messageId. Redact indistinguishable copied
  -- previews only in this conversation and only at/after the source send time.
  -- Generic notifications and independent forwarded messages are not erased.
  UPDATE public.chat_notifications n SET text = 'Сообщение'
  FROM public.chat_messages m
  CROSS JOIN LATERAL (SELECT btrim(regexp_replace(m.message, '^::(reply|forward):[^\n]*\n', ''),
    chr(9)||chr(10)||chr(11)||chr(12)||chr(13)||chr(32)||chr(160)||chr(5760)
    ||chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)
    ||chr(8199)||chr(8200)||chr(8201)||chr(8202)||chr(8232)||chr(8233)||chr(8239)
    ||chr(8287)||chr(12288)||chr(65279)) AS body) preview
  WHERE m.id = ANY(ids) AND m.conversation_id = conversation AND m.author_id = actor
    AND m.message IS DISTINCT FROM '::deleted:' AND n.conversation_id = conversation
    AND n.created_at >= m.created_at AND n.text IS DISTINCT FROM 'Сообщение'
    AND char_length(n.text) BETWEEN 1 AND 90
    AND (n.text = preview.body OR
      (char_length(n.text) >= 45 AND n.text = left(preview.body,char_length(n.text)) AND
        (SELECT sum(CASE WHEN ascii(ch) > 65535 THEN 2 ELSE 1 END)
         FROM regexp_split_to_table(n.text,'') AS c(ch)) = 90));

  UPDATE public.chat_messages
  SET message = '::deleted:', attachment_id = NULL
  WHERE id = ANY(ids) AND conversation_id = conversation AND author_id = actor
    AND (message IS DISTINCT FROM '::deleted:' OR attachment_id IS NOT NULL);
  RETURN jsonb_build_object('deleted', ids);
END;
$$;

REVOKE ALL ON FUNCTION public.crm_messenger_delete_own(bigint, bigint, bigint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_messenger_delete_own(bigint, bigint, bigint[]) TO crm_push_service;

-- Piggyback on an existing thread read for rows aged out of the newest page.
CREATE OR REPLACE FUNCTION public.crm_messenger_deleted_ids(
  actor bigint, conversation bigint, messages bigint[]
) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT coalesce(jsonb_agg(d.message_id ORDER BY d.message_id), '[]'::jsonb)
  FROM public.crm_messenger_deletion_audit d
  WHERE cardinality(messages) BETWEEN 1 AND 500 AND d.message_id = ANY(messages)
    AND d.conversation_id = conversation
    AND EXISTS (SELECT FROM public.chat_conversation_members m
      WHERE m.conversation_id = conversation AND m.user_id = actor);
$$;
REVOKE ALL ON FUNCTION public.crm_messenger_deleted_ids(bigint,bigint,bigint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_messenger_deleted_ids(bigint,bigint,bigint[]) TO crm_push_service;

COMMIT;
