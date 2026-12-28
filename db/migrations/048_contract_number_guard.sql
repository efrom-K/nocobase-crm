-- Execute as the CRM database owner. The application cannot access these tables as CRM resources.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.draft_contracts,public.forming_contracts,public.rental_contracts,public.completed_contracts IN SHARE ROW EXCLUSIVE MODE;
CREATE OR REPLACE FUNCTION public.kn_registry_number(v text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT nullif(lower(btrim(regexp_replace(translate(normalize(v,NFC),
   U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF‐‑‒–—―−﹘﹣－АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
   '                   ----------абвгдеёжзийклмнопрстуфхцчшщъыьэюя'), '[[:space:]]+', ' ', 'g'))),'')
$$;
CREATE TABLE IF NOT EXISTS public.kn_registry_number_occupancy (
 key text PRIMARY KEY, usages bigint NOT NULL CHECK(usages>=0)
);
-- One live permit per reader/source/destination. A successful move consumes a source once
-- across all allowed destinations, even when two users read the same source concurrently.
CREATE TABLE IF NOT EXISTS public.kn_registry_number_tickets (
 token uuid NOT NULL UNIQUE, actor bigint NOT NULL, roles text NOT NULL,
 src text NOT NULL, src_id bigint NOT NULL, dest text NOT NULL, expires timestamptz NOT NULL,
 PRIMARY KEY (actor,roles,src,src_id,dest)
);
CREATE INDEX IF NOT EXISTS kn_registry_number_tickets_expiry ON public.kn_registry_number_tickets(expires);
CREATE TABLE IF NOT EXISTS public.kn_registry_number_transfers (
 src text NOT NULL, src_id bigint NOT NULL, PRIMARY KEY(src,src_id)
);
REVOKE ALL ON public.kn_registry_number_occupancy,public.kn_registry_number_tickets,public.kn_registry_number_transfers FROM PUBLIC;
-- Re-runnable under the four table locks. Only derived counts are rebuilt; never renumber or touch contracts.
DELETE FROM public.kn_registry_number_occupancy;
INSERT INTO public.kn_registry_number_occupancy
 SELECT key,count(*) FROM (SELECT public.kn_registry_number(contract_number) AS key FROM public.draft_contracts
 UNION ALL SELECT public.kn_registry_number(contract_number) FROM public.forming_contracts
 UNION ALL SELECT public.kn_registry_number(contract_number) FROM public.rental_contracts
 UNION ALL SELECT public.kn_registry_number(contract_number) FROM public.completed_contracts) n
 WHERE key IS NOT NULL GROUP BY key;

CREATE OR REPLACE FUNCTION public.kn_registry_number_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE old_key text; new_key text; move_token text; ticket public.kn_registry_number_tickets%ROWTYPE; source_key text;
  source_object bigint; is_move boolean := false;
BEGIN
 IF TG_OP!='INSERT' THEN old_key:=public.kn_registry_number(OLD.contract_number); END IF;
 IF TG_OP!='DELETE' THEN new_key:=public.kn_registry_number(NEW.contract_number); END IF;
 IF TG_OP='DELETE' THEN
   DELETE FROM public.kn_registry_number_tickets WHERE src=TG_TABLE_NAME AND src_id=OLD.id;
   DELETE FROM public.kn_registry_number_transfers WHERE src=TG_TABLE_NAME AND src_id=OLD.id;
 END IF;
 IF TG_OP='UPDATE' AND old_key IS NOT DISTINCT FROM new_key THEN RETURN NULL; END IF;
 IF TG_OP='INSERT' THEN move_token:=nullif(current_setting('kn_registry.ticket',true),''); END IF;
 IF move_token IS NOT NULL THEN
   DELETE FROM public.kn_registry_number_tickets
    WHERE token=move_token::uuid AND actor=nullif(current_setting('kn_registry.actor',true),'')::bigint
    AND roles=current_setting('kn_registry.roles',true) AND dest=TG_TABLE_NAME AND expires>clock_timestamp() RETURNING * INTO ticket;
   IF NOT FOUND OR NOT ((ticket.src='draft_contracts' AND TG_TABLE_NAME IN ('forming_contracts','rental_contracts'))
       OR (ticket.src='forming_contracts' AND TG_TABLE_NAME='rental_contracts')
       OR (ticket.src='rental_contracts' AND TG_TABLE_NAME='completed_contracts')
       OR (ticket.src='completed_contracts' AND TG_TABLE_NAME='rental_contracts')) THEN
     RAISE EXCEPTION 'KN_CONTRACT_MOVE_INVALID' USING ERRCODE='P0001';
   END IF;
   EXECUTE format('SELECT public.kn_registry_number(contract_number),object_id FROM public.%I WHERE id=$1 FOR SHARE',ticket.src)
    INTO source_key,source_object USING ticket.src_id;
   IF source_key IS NULL OR source_key IS DISTINCT FROM new_key OR source_object IS DISTINCT FROM NEW.object_id THEN
     RAISE EXCEPTION 'KN_CONTRACT_MOVE_INVALID' USING ERRCODE='P0001';
   END IF;
   INSERT INTO public.kn_registry_number_transfers(src,src_id) VALUES(ticket.src,ticket.src_id) ON CONFLICT DO NOTHING;
   IF NOT FOUND THEN RAISE EXCEPTION 'KN_CONTRACT_MOVE_INVALID' USING ERRCODE='P0001'; END IF;
   is_move:=true;
 END IF;
 IF new_key IS NOT NULL THEN
   IF is_move THEN
     UPDATE public.kn_registry_number_occupancy SET usages=usages+1 WHERE key=new_key;
     IF NOT FOUND THEN RAISE EXCEPTION 'KN_CONTRACT_NUMBER_STATE'; END IF;
   ELSE
     INSERT INTO public.kn_registry_number_occupancy VALUES(new_key,1) ON CONFLICT DO NOTHING;
     IF NOT FOUND THEN RAISE EXCEPTION 'KN_CONTRACT_NUMBER_EXISTS' USING ERRCODE='P0001'; END IF;
   END IF;
 END IF;
 IF old_key IS NOT NULL THEN
   UPDATE public.kn_registry_number_occupancy SET usages=usages-1 WHERE key=old_key;
   IF NOT FOUND THEN RAISE EXCEPTION 'KN_CONTRACT_NUMBER_STATE'; END IF;
   DELETE FROM public.kn_registry_number_occupancy WHERE key=old_key AND usages=0;
 END IF;
 RETURN NULL;
END $$;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['draft_contracts','forming_contracts','rental_contracts','completed_contracts'] LOOP
   EXECUTE format('DROP TRIGGER IF EXISTS kn_registry_number_guard ON public.%I',t);
   EXECUTE format('CREATE TRIGGER kn_registry_number_guard AFTER INSERT OR DELETE OR UPDATE OF contract_number ON public.%I FOR EACH ROW EXECUTE FUNCTION public.kn_registry_number_guard()',t);
 END LOOP;
END $$;
COMMIT;
