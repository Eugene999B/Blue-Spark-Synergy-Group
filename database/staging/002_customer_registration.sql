-- Staging only. Run after 001. Production function owner and key custody require security review.
BEGIN;
-- Restrict direct read privileges to the columns actually needed by staff screens.
REVOKE SELECT ON blue_spark.customers,blue_spark.guarantors FROM blue_spark_app;
GRANT SELECT(id,branch_id,reference,full_name,business_type,phone_verified_at,created_at,updated_at,version)
 ON blue_spark.customers TO blue_spark_app;
GRANT SELECT(id,branch_id,customer_id,full_name,relationship,verified_at,created_at)
 ON blue_spark.guarantors TO blue_spark_app;
CREATE UNIQUE INDEX IF NOT EXISTS uq_registration_request ON blue_spark.audit_events(request_id)
 WHERE event_type IN ('CUSTOMER_REGISTERED','GUARANTOR_REGISTERED');
CREATE UNIQUE INDEX IF NOT EXISTS uq_guarantor_phone_per_customer ON blue_spark.guarantors(customer_id,phone_lookup_hmac);

-- Atomic registration; caller identity is bound by the verified JWT in the API transaction.
CREATE OR REPLACE FUNCTION blue_spark.registration_actor(target_branch uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 SELECT s.id INTO actor FROM blue_spark.staff s
 JOIN blue_spark.staff_grants g ON g.staff_id=s.id
 JOIN blue_spark.branches b ON b.id=target_branch
 WHERE s.provider_subject=nullif(current_setting('bs.actor_subject',true),'')
 AND s.active AND s.mfa_enrolled AND s.deactivated_at IS NULL
 AND g.active AND g.revoked_at IS NULL AND b.active
 AND g.role='ORIGINATOR' AND g.branch_id=target_branch;
 IF actor IS NULL THEN RAISE EXCEPTION 'Registration not authorized' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $$;
REVOKE ALL ON FUNCTION blue_spark.registration_actor(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION blue_spark.register_customer(target_branch uuid, customer_name text, kind text,
 cipher bytea, lookup_digest bytea, request_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; new_id uuid:=gen_random_uuid();
BEGIN
 actor:=blue_spark.registration_actor(target_branch);
 IF request_key IS NULL OR customer_name IS NULL OR kind IS NULL OR cipher IS NULL OR lookup_digest IS NULL
 OR length(trim(customer_name)) NOT BETWEEN 3 AND 180 OR length(trim(kind)) NOT BETWEEN 3 AND 100
 OR octet_length(cipher) NOT BETWEEN 30 AND 256 OR octet_length(lookup_digest)<>32
 THEN RAISE EXCEPTION 'Invalid registration' USING ERRCODE='22023'; END IF;
 INSERT INTO blue_spark.customers(id,branch_id,reference,full_name,business_type,phone_ciphertext,phone_lookup_hmac,created_by)
 VALUES(new_id,target_branch,'BS-'||upper(replace(new_id::text,'-','')),trim(customer_name),trim(kind),cipher,lookup_digest,actor);
 INSERT INTO blue_spark.audit_events(actor_staff_id,event_type,object_type,object_id,branch_id,request_id)
 VALUES(actor,'CUSTOMER_REGISTERED','CUSTOMER',new_id,target_branch,request_key);
 RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION blue_spark.register_customer(uuid,text,text,bytea,bytea,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blue_spark.register_customer(uuid,text,text,bytea,bytea,uuid) TO blue_spark_app;

CREATE OR REPLACE FUNCTION blue_spark.register_guarantor(target_branch uuid, target_customer uuid, guarantor_name text,
 relation text,cipher bytea,lookup_digest bytea,request_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; new_id uuid:=gen_random_uuid();
BEGIN
 actor:=blue_spark.registration_actor(target_branch);
 IF NOT EXISTS(SELECT 1 FROM blue_spark.customers WHERE id=target_customer AND branch_id=target_branch)
 THEN RAISE EXCEPTION 'Customer not available in branch' USING ERRCODE='42501'; END IF;
 IF request_key IS NULL OR guarantor_name IS NULL OR relation IS NULL OR cipher IS NULL OR lookup_digest IS NULL
 OR length(trim(guarantor_name)) NOT BETWEEN 3 AND 180 OR length(trim(relation)) NOT BETWEEN 2 AND 100
 OR octet_length(cipher) NOT BETWEEN 30 AND 256 OR octet_length(lookup_digest)<>32
 THEN RAISE EXCEPTION 'Invalid registration' USING ERRCODE='22023'; END IF;
 INSERT INTO blue_spark.guarantors(id,branch_id,customer_id,full_name,phone_ciphertext,phone_lookup_hmac,relationship)
 VALUES(new_id,target_branch,target_customer,trim(guarantor_name),cipher,lookup_digest,trim(relation));
 INSERT INTO blue_spark.audit_events(actor_staff_id,event_type,object_type,object_id,branch_id,request_id)
 VALUES(actor,'GUARANTOR_REGISTERED','GUARANTOR',new_id,target_branch,request_key);
 RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION blue_spark.register_guarantor(uuid,uuid,text,text,bytea,bytea,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blue_spark.register_guarantor(uuid,uuid,text,text,bytea,bytea,uuid) TO blue_spark_app;
COMMIT;
