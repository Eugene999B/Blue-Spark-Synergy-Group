BEGIN;
INSERT INTO blue_spark.branches(id,code,name) VALUES ('10000000-0000-0000-0000-000000000001','AUTH_TEST','Test branch');
INSERT INTO blue_spark.staff(id,provider_subject,email,display_name,active,mfa_enrolled) VALUES
 ('20000000-0000-0000-0000-000000000001','staff:phone','staff@example.invalid','Test staff',true,true),
 ('20000000-0000-0000-0000-000000000002','staff:inactive','disabled@example.invalid','Test inactive',false,true);
INSERT INTO blue_spark.staff_grants(staff_id,branch_id,role,active) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','ORIGINATOR',true),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','ORIGINATOR',true);
INSERT INTO blue_spark.staff_phone_identities VALUES
 ('20000000-0000-0000-0000-000000000001',decode(repeat('aa',32),'hex'),true,now()),
 ('20000000-0000-0000-0000-000000000002',decode(repeat('bb',32),'hex'),true,now());
INSERT INTO blue_spark.customers(id,branch_id,reference,full_name,business_type,phone_ciphertext,phone_lookup_hmac,phone_verified_at,created_by) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','AUTH_CUST_A','Test customer A','Retail',decode(repeat('11',48),'hex'),decode(repeat('cc',32),'hex'),now(),'20000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','AUTH_CUST_B','Test customer B','Retail',decode(repeat('22',48),'hex'),decode(repeat('dd',32),'hex'),NULL,'20000000-0000-0000-0000-000000000001');
INSERT INTO blue_spark.customer_phone_identities VALUES ('30000000-0000-0000-0000-000000000001','customer:phone',true,now()),('30000000-0000-0000-0000-000000000002','customer:unverified',true,now());
SET LOCAL ROLE blue_spark_app;
DO $$BEGIN
 IF (SELECT count(*) FROM blue_spark.staff_phone_session(decode(repeat('aa',32),'hex')))<>0 THEN RAISE EXCEPTION 'Anonymous staff'; END IF;
 PERFORM set_config('bs.actor_subject','staff:phone',true);
 IF (SELECT count(*) FROM blue_spark.staff_phone_session(decode(repeat('aa',32),'hex')))<>1 THEN RAISE EXCEPTION 'Staff cannot access own assignment'; END IF;
 IF (SELECT count(*) FROM blue_spark.staff_phone_session(decode(repeat('bb',32),'hex')))<>0 THEN RAISE EXCEPTION 'Wrong phone accepted'; END IF;
 IF (SELECT count(*) FROM blue_spark.customer_phone_session(decode(repeat('cc',32),'hex')))<>0 THEN RAISE EXCEPTION 'Cross audience access'; END IF;
 PERFORM set_config('bs.actor_subject','staff:inactive',true);
 IF (SELECT count(*) FROM blue_spark.staff_phone_session(decode(repeat('bb',32),'hex')))<>0 THEN RAISE EXCEPTION 'Disabled staff accepted'; END IF;
 PERFORM set_config('bs.actor_subject','customer:phone',true);
 IF (SELECT count(*) FROM blue_spark.customer_phone_session(decode(repeat('cc',32),'hex')))<>1 THEN RAISE EXCEPTION 'Customer profile missing'; END IF;
 IF (SELECT count(*) FROM blue_spark.customer_phone_session(decode(repeat('dd',32),'hex')))<>0 THEN RAISE EXCEPTION 'Other phone accepted'; END IF;
 PERFORM set_config('bs.actor_subject','customer:unverified',true);
 IF (SELECT count(*) FROM blue_spark.customer_phone_session(decode(repeat('dd',32),'hex')))<>0 THEN RAISE EXCEPTION 'Unverified customer accepted'; END IF;
 BEGIN PERFORM * FROM blue_spark.customer_phone_identities; RAISE EXCEPTION 'Identity mapping exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
