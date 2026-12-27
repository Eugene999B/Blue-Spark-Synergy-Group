BEGIN;
INSERT INTO blue_spark.branches(id,code,name) VALUES ('10000000-0000-0000-0000-000000000001','SMS_TEST','Test branch');
INSERT INTO blue_spark.staff(id,provider_subject,email,display_name,active,mfa_enrolled) VALUES ('20000000-0000-0000-0000-000000000001','sms:staff','sms@example.invalid','Test staff',true,true);
INSERT INTO blue_spark.staff_phone_identities VALUES ('20000000-0000-0000-0000-000000000001',decode(repeat('aa',32),'hex'),true,now());
INSERT INTO blue_spark.customers(id,branch_id,reference,full_name,business_type,phone_ciphertext,phone_lookup_hmac,created_by) VALUES ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','SMS_TEST_CUSTOMER','Test customer','Retail',decode(repeat('11',48),'hex'),decode(repeat('bb',32),'hex'),'20000000-0000-0000-0000-000000000001');
SET LOCAL ROLE blue_spark_app;
DO $$
DECLARE key uuid:=gen_random_uuid(); a bytea:=decode(repeat('aa',32),'hex'); b bytea:=decode(repeat('bb',32),'hex');
BEGIN
 IF blue_spark.reserve_identity_sms(gen_random_uuid(),a,'staff','login') THEN RAISE EXCEPTION 'Routine sign-in SMS accepted'; END IF;
 IF blue_spark.reserve_identity_sms(gen_random_uuid(),decode(repeat('cc',32),'hex'),'customer','activation') THEN RAISE EXCEPTION 'Unregistered recipient'; END IF;
 IF blue_spark.reserve_identity_sms(gen_random_uuid(),b,'customer','recovery') THEN RAISE EXCEPTION 'Unverified recovery accepted'; END IF;
 IF NOT blue_spark.reserve_identity_sms(key,a,'staff','recovery') THEN RAISE EXCEPTION 'Recovery reservation failed'; END IF;
 IF blue_spark.reserve_identity_sms(key,b,'customer','activation') THEN RAISE EXCEPTION 'Replayed request accepted'; END IF;
 IF blue_spark.reserve_identity_sms(gen_random_uuid(),a,'staff','activation') THEN RAISE EXCEPTION 'Cooldown bypass'; END IF;
 IF NOT blue_spark.reserve_identity_sms(gen_random_uuid(),b,'customer','activation') THEN RAISE EXCEPTION 'Registered activation failed'; END IF;
 BEGIN PERFORM * FROM blue_spark.identity_sms_reservations; RAISE EXCEPTION 'SMS metadata exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$BEGIN IF (SELECT count(*) FROM blue_spark.identity_sms_reservations)<>2 THEN RAISE EXCEPTION 'Unexpected SMS reservations'; END IF; END $$;
ROLLBACK;
