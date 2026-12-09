CREATE OR REPLACE FUNCTION public.crm_messenger_preferences(
  actor bigint, operation text, conversation bigint, folder bigint, label text, file bigint, add_item boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  target_folder bigint := folder;
  result jsonb;
BEGIN
  IF operation = 'presence-touch' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('crm-presence-' || actor, 0));
    UPDATE public.chat_presence SET last_seen_at = now() WHERE user_id = actor;
    IF NOT FOUND THEN
      INSERT INTO public.chat_presence (user_id,last_seen_at) VALUES (actor,now());
    END IF;
    RETURN '{}'::jsonb;
  END IF;

  IF conversation IS NOT NULL AND NOT EXISTS (SELECT FROM public.chat_conversation_members
    WHERE conversation_id = conversation AND user_id = actor) THEN RETURN NULL;
  END IF;

  CASE operation
    WHEN 'presence-list' THEN
      IF conversation IS NULL THEN RETURN NULL; END IF;
      SELECT coalesce(jsonb_object_agg(s.user_id,s.last_seen_at),'{}'::jsonb) INTO result
      FROM (SELECT p.user_id,max(p.last_seen_at) AS last_seen_at FROM public.chat_presence p
        JOIN public.chat_conversation_members m ON m.user_id=p.user_id AND m.conversation_id=conversation
        GROUP BY p.user_id) s;
      RETURN result;
    WHEN 'group-update' THEN
      IF file IS NOT NULL AND NOT public.crm_messenger_owns_attachment(actor,file) THEN
        RAISE EXCEPTION 'File unavailable' USING ERRCODE = '42501';
      END IF;
      UPDATE public.chat_conversations SET name=coalesce(label,name),avatar_id=coalesce(file,avatar_id)
        WHERE id=conversation AND is_group;
      IF NOT FOUND THEN RETURN NULL; END IF;
    WHEN 'folder-create' THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('crm-folder-' || actor,0));
      INSERT INTO public.chat_folders (user_id,name,sort_order,created_at)
      SELECT actor,label,coalesce(max(sort_order),-1)+1,now() FROM public.chat_folders WHERE user_id=actor
      RETURNING id INTO target_folder;
      IF conversation IS NOT NULL THEN
        INSERT INTO public.chat_folder_items (folder_id,conversation_id) VALUES (target_folder,conversation);
      END IF;
      RETURN jsonb_build_object('id',target_folder,'name',label,'convIds',
        CASE WHEN conversation IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(conversation) END);
    WHEN 'folder-set' THEN
      IF conversation IS NULL THEN RETURN NULL; END IF;
      PERFORM FROM public.chat_folders WHERE id=target_folder AND user_id=actor FOR UPDATE;
      IF NOT FOUND THEN RETURN NULL; END IF;
      IF add_item THEN
        INSERT INTO public.chat_folder_items (folder_id,conversation_id) SELECT target_folder,conversation
        WHERE NOT EXISTS (SELECT FROM public.chat_folder_items WHERE folder_id=target_folder AND conversation_id=conversation);
      ELSE
        DELETE FROM public.chat_folder_items WHERE folder_id=target_folder AND conversation_id=conversation;
      END IF;
    ELSE
      RAISE EXCEPTION 'Invalid messenger operation' USING ERRCODE = '22023';
  END CASE;
  RETURN '{}'::jsonb;
END;
$$;
REVOKE ALL ON FUNCTION public.crm_messenger_preferences(bigint,text,bigint,bigint,text,bigint,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_messenger_preferences(bigint,text,bigint,bigint,text,bigint,boolean) TO crm_push_service;

-- Notification insertion uses NocoBase so the existing delivery workflow runs.
LOCK TABLE "dataSourcesRolesResources", "dataSourcesRolesResourcesActions" IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO "dataSourcesRolesResources" (id,"createdAt","updatedAt","dataSourceKey","roleName",name,"usingActionsConfig")
SELECT coalesce(max(id),0)+1,now(),now(),'main','requests_service','chat_notifications',true
FROM "dataSourcesRolesResources"
HAVING count(*) FILTER (WHERE "dataSourceKey"='main' AND "roleName"='requests_service' AND name='chat_notifications')=0;

INSERT INTO "dataSourcesRolesResourcesActions" (id,"createdAt","updatedAt","rolesResourceId",name,fields,"scopeId")
SELECT (SELECT coalesce(max(id),0)+1 FROM "dataSourcesRolesResourcesActions"),now(),now(),r.id,'create',
  '["user_id","conversation_id","title","text","is_read","created_at"]'::jsonb,NULL
FROM "dataSourcesRolesResources" r
WHERE r."dataSourceKey"='main' AND r."roleName"='requests_service' AND r.name='chat_notifications'
  AND NOT EXISTS (SELECT FROM "dataSourcesRolesResourcesActions" a WHERE a."rolesResourceId"=r.id AND a.name='create');
