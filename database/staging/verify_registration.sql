-- Isolated CI only; no customer data survives.
BEGIN;
INSERT INTO blue_spark.branches(id,code,name) VALUES
 ('10000000-0000-0000-0000-000000000001','REG_A','Test A'),('10000000-0000-0000-0000-000000000002','REG_B','Test B');
INSERT INTO blue_spark.staff(id,provider_subject,email,display_name,active,mfa_enrolled) VALUES
 ('20000000-0000-0000-0000-000000000001','register:a','a@example.invalid','Test A',true,true),
 ('20000000-0000-0000-0000-000000000002','register:head','head@example.invalid','Test Head',true,true),
 ('20000000-0000-0000-0000-000000000003','register:off','off@example.invalid','Test Off',false,true);
INSERT INTO blue_spark.staff_grants(staff_id,branch_id,role,active) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','ORIGINATOR',true),
 ('20000000-0000-0000-0000-000000000002',NULL,'HEAD_OFFICE',true),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','ORIGINATOR',true);
SET LOCAL ROLE blue_spark_app;
DO $$
DECLARE a uuid:='10000000-0000-0000-0000-000000000001'; b uuid:='10000000-0000-0000-0000-000000000002';
 cid uuid; gid uuid; cipher bytea:=decode(repeat('11',48),'hex'); digest bytea:=decode(repeat('aa',32),'hex');
 req uuid:='30000000-0000-0000-0000-000000000001';
BEGIN
 BEGIN PERFORM blue_spark.register_customer(a,'Test Person','Trading',cipher,digest,req); RAISE EXCEPTION 'Anonymous accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('bs.actor_subject','register:head',true);
 BEGIN PERFORM blue_spark.register_customer(a,'Test Person','Trading',cipher,digest,req); RAISE EXCEPTION 'Head office bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('bs.actor_subject','register:off',true);
 BEGIN PERFORM blue_spark.register_customer(a,'Test Person','Trading',cipher,digest,req); RAISE EXCEPTION 'Disabled accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('bs.actor_subject','register:a',true);
 BEGIN PERFORM blue_spark.register_customer(b,'Test Person','Trading',cipher,digest,req); RAISE EXCEPTION 'Branch bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 cid:=blue_spark.register_customer(a,'Test Person','Trading',cipher,digest,req);
 IF (SELECT count(*) FROM blue_spark.customers WHERE id=cid)<>1 THEN RAISE EXCEPTION 'Customer not persisted'; END IF;
 BEGIN PERFORM blue_spark.register_customer(a,'Test Other','Trading',cipher,decode(repeat('bb',32),'hex'),req);
 RAISE EXCEPTION 'Request replay accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN PERFORM blue_spark.register_customer(a,'Test Other','Trading',cipher,digest,gen_random_uuid());
 RAISE EXCEPTION 'Duplicate phone accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN PERFORM blue_spark.register_guarantor(b,cid,'Test Guarantor','Sibling',cipher,digest,gen_random_uuid());
 RAISE EXCEPTION 'Cross-branch guarantor accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 gid:=blue_spark.register_guarantor(a,cid,'Test Guarantor','Sibling',cipher,digest,gen_random_uuid());
 IF (SELECT count(*) FROM blue_spark.guarantors WHERE id=gid)<>1 THEN RAISE EXCEPTION 'Guarantor not persisted'; END IF;
 BEGIN PERFORM phone_ciphertext FROM blue_spark.customers; RAISE EXCEPTION 'Ciphertext exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM phone_lookup_hmac FROM blue_spark.guarantors; RAISE EXCEPTION 'Phone lookup exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$BEGIN
 IF (SELECT count(*) FROM blue_spark.customers)<>1 OR (SELECT count(*) FROM blue_spark.guarantors)<>1
 OR (SELECT count(*) FROM blue_spark.audit_events WHERE event_type IN ('CUSTOMER_REGISTERED','GUARANTOR_REGISTERED'))<>2
 THEN RAISE EXCEPTION 'Registration or audit not atomic'; END IF;
END $$;
ROLLBACK;
