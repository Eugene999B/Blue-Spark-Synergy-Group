-- Run with psql -v ON_ERROR_STOP=1 after 001_identity_customer_security.sql.
-- Validate in a fresh throwaway database. Everything below is rolled back.
BEGIN;
INSERT INTO blue_spark.branches(id,code,name)
VALUES ('10000000-0000-0000-0000-000000000001','TEST_A','Demo Branch A'),
       ('10000000-0000-0000-0000-000000000002','TEST_B','Demo Branch B');
INSERT INTO blue_spark.staff(id,provider_subject,email,display_name,active,mfa_enrolled)
VALUES ('20000000-0000-0000-0000-000000000001','test:officer-a','test-officer-a@example.invalid','Demo Officer A',true,true),
       ('20000000-0000-0000-0000-000000000002','test:head-office','test-head-office@example.invalid','Demo Head Office',true,true),
       ('20000000-0000-0000-0000-000000000003','test:disabled','test-disabled@example.invalid','Demo Disabled Officer',false,true);
INSERT INTO blue_spark.staff_grants(staff_id,branch_id,role,active)
VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','ORIGINATOR',true),
       ('20000000-0000-0000-0000-000000000002',NULL,'HEAD_OFFICE',true),
       ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','ORIGINATOR',true);
INSERT INTO blue_spark.customers(id,branch_id,reference,full_name,business_type,phone_ciphertext,phone_lookup_hmac,created_by)
VALUES ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','TEST_CUST_A','Fictional Customer A','Trading',decode(repeat('11',32),'hex'),decode(repeat('aa',32),'hex'),'20000000-0000-0000-0000-000000000001'),
       ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','TEST_CUST_B','Fictional Customer B','Services',decode(repeat('22',32),'hex'),decode(repeat('bb',32),'hex'),'20000000-0000-0000-0000-000000000001');
INSERT INTO blue_spark.guarantors(id,branch_id,customer_id,full_name,phone_ciphertext,phone_lookup_hmac,relationship)
VALUES ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Fictional Guarantor A',decode(repeat('33',32),'hex'),decode(repeat('cc',32),'hex'),'Sister'),
       ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','Fictional Guarantor B',decode(repeat('44',32),'hex'),decode(repeat('dd',32),'hex'),'Brother');

-- SET ROLE runs assertions as the same restricted identity that a live API will use.
SET LOCAL ROLE blue_spark_app;
DO $$BEGIN IF (SELECT count(*) FROM blue_spark.customers)<>0 THEN RAISE EXCEPTION 'Anonymous customer data leak'; END IF; END $$;
SELECT set_config('bs.actor_subject','test:officer-a',true);
DO $$BEGIN
 IF (SELECT count(*) FROM blue_spark.customers)<>1 THEN RAISE EXCEPTION 'Officer must see exactly one branch'; END IF;
 IF (SELECT count(*) FROM blue_spark.guarantors)<>1 THEN RAISE EXCEPTION 'Guarantors must match branch'; END IF;
 IF (SELECT reference FROM blue_spark.customers LIMIT 1)<>'TEST_CUST_A' THEN RAISE EXCEPTION 'Officer read wrong branch'; END IF;
END $$;
SELECT set_config('bs.actor_subject','test:head-office',true);
DO $$BEGIN IF (SELECT count(*) FROM blue_spark.customers)<>2 THEN RAISE EXCEPTION 'Head Office scope should include both branches'; END IF; END $$;
SELECT set_config('bs.actor_subject','test:disabled',true);
DO $$BEGIN IF (SELECT count(*) FROM blue_spark.customers)<>0 THEN RAISE EXCEPTION 'Disabled account gained access'; END IF; END $$;
SELECT set_config('bs.actor_subject','test:someone-who-does-not-exist',true);
DO $$BEGIN IF (SELECT count(*) FROM blue_spark.customers)<>0 THEN RAISE EXCEPTION 'Unknown account gained access'; END IF; END $$;
RESET ROLE;
DO $$BEGIN
 IF has_table_privilege('blue_spark_app','blue_spark.customers','INSERT') THEN RAISE EXCEPTION 'App can insert without audited service'; END IF;
 IF has_table_privilege('blue_spark_app','blue_spark.staff','SELECT') THEN RAISE EXCEPTION 'Raw staff directory exposed'; END IF;
 IF has_table_privilege('blue_spark_app','blue_spark.customer_login_challenges','SELECT') THEN RAISE EXCEPTION 'OTP records exposed'; END IF;
 IF has_table_privilege('blue_spark_app','blue_spark.staff_invitations','SELECT') THEN RAISE EXCEPTION 'Activation token hashes exposed'; END IF;
END $$;
ROLLBACK;
