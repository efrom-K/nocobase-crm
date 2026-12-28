-- Run only in fresh disposable PostgreSQL DB; never production. The fixture's setup will fail if real contract tables exist.
CREATE TABLE public.draft_contracts(id bigint PRIMARY KEY,contract_number text,object_id bigint,notes text);
CREATE TABLE public.forming_contracts(LIKE public.draft_contracts INCLUDING ALL);
CREATE TABLE public.rental_contracts(LIKE public.draft_contracts INCLUDING ALL);
CREATE TABLE public.completed_contracts(LIKE public.draft_contracts INCLUDING ALL);
INSERT INTO draft_contracts VALUES(5,'Legacy',9);
INSERT INTO rental_contracts VALUES(5,' legacy ',9);
\ir ../db/migrations/048_contract_number_guard.sql
DO $$
BEGIN
 IF public.kn_registry_number(U&'  Б\00A0\00A0 04\201111\201326 ') <> 'б 04-11-26' OR
    public.kn_registry_number(' №001/А ') = public.kn_registry_number(' №01/а ') OR
    public.kn_registry_number(U&'  \00A0') IS NOT NULL OR
    public.kn_registry_number(U&'Cafe\0301') IS DISTINCT FROM public.kn_registry_number('Café') THEN
   RAISE EXCEPTION 'normalization'; END IF;
 UPDATE rental_contracts SET notes='editable',contract_number='LEGACY' WHERE id=5;
 INSERT INTO forming_contracts VALUES(7,NULL,9);
 INSERT INTO draft_contracts VALUES(8,'',NULL);
 INSERT INTO draft_contracts VALUES(11,'№ 123-26',2);
 BEGIN INSERT INTO rental_contracts VALUES(12,' № 123–26 ',88);
   RAISE EXCEPTION 'created duplicate'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'KN_CONTRACT_NUMBER_EXISTS' THEN RAISE;END IF; END;
 BEGIN UPDATE forming_contracts SET contract_number='№ 123-26' WHERE id=7;
   RAISE EXCEPTION 'renamed to duplicate'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'KN_CONTRACT_NUMBER_EXISTS' THEN RAISE;END IF; END;
 IF (SELECT contract_number FROM forming_contracts WHERE id=7) IS NOT NULL THEN RAISE EXCEPTION 'partial save';END IF;
 UPDATE draft_contracts SET contract_number='№ 124-26' WHERE id=11;
 INSERT INTO completed_contracts VALUES(12,'№ 123-26',88);
END $$;
CREATE FUNCTION pg_temp.sim_move(src text,sid bigint,dst text,did bigint,wrong_object boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
DECLARE nonce uuid:=gen_random_uuid();num text;obj bigint;
BEGIN
 EXECUTE format('SELECT contract_number,object_id FROM %I WHERE id=$1',src) INTO num,obj USING sid;
 INSERT INTO public.kn_registry_number_tickets VALUES(nonce,123,'["clerk"]',src,sid,dst,clock_timestamp()+interval '2 min');
 PERFORM set_config('kn_registry.ticket',nonce::text,true),set_config('kn_registry.actor','123',true),set_config('kn_registry.roles','["clerk"]',true);
 EXECUTE format('INSERT INTO %I(id,contract_number,object_id) VALUES($1,$2,$3)',dst) USING did,num,CASE WHEN wrong_object THEN obj+1 ELSE obj END;
 PERFORM set_config('kn_registry.ticket','',true);
END $$;
DO $$
BEGIN
 BEGIN PERFORM pg_temp.sim_move('draft_contracts',11,'forming_contracts',19,true);
   RAISE EXCEPTION 'incorrect object allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'KN_CONTRACT_MOVE_INVALID' THEN RAISE;END IF; END;
 PERFORM pg_temp.sim_move('draft_contracts',11,'forming_contracts',19);
 BEGIN PERFORM pg_temp.sim_move('draft_contracts',11,'rental_contracts',20);
   RAISE EXCEPTION 'source twice'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'KN_CONTRACT_MOVE_INVALID' THEN RAISE;END IF; END;
 DELETE FROM draft_contracts WHERE id=11;
 PERFORM pg_temp.sim_move('forming_contracts',19,'rental_contracts',20);
 DELETE FROM forming_contracts WHERE id=19;
 PERFORM pg_temp.sim_move('rental_contracts',20,'completed_contracts',21);
 DELETE FROM rental_contracts WHERE id=20;
 PERFORM pg_temp.sim_move('completed_contracts',21,'rental_contracts',22);
 DELETE FROM completed_contracts WHERE id=21;
 PERFORM pg_temp.sim_move('draft_contracts',5,'rental_contracts',23); -- historical collision: unchanged number still moves.
 DELETE FROM draft_contracts WHERE id=5;
 IF (SELECT usages FROM kn_registry_number_occupancy WHERE key='legacy')<>2 OR
    (SELECT usages FROM kn_registry_number_occupancy WHERE key='№ 124-26')<>1 THEN RAISE EXCEPTION 'lifecycle counts incorrect'; END IF;
 DELETE FROM rental_contracts WHERE id=22;
 INSERT INTO forming_contracts VALUES(23,'№ 124-26',77);
END $$;
