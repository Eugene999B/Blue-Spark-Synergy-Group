-- Staging migration; identity links must be independently verified before provisioning.
BEGIN;
CREATE TABLE IF NOT EXISTS blue_spark.staff_phone_identities(
 staff_id uuid PRIMARY KEY REFERENCES blue_spark.staff(id),
 phone_lookup_hmac bytea NOT NULL UNIQUE CHECK(octet_length(phone_lookup_hmac)=32),
 active boolean NOT NULL DEFAULT false,
 verified_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS blue_spark.customer_phone_identities(
 customer_id uuid PRIMARY KEY REFERENCES blue_spark.customers(id),
 provider_subject text NOT NULL UNIQUE CHECK(length(provider_subject) BETWEEN 1 AND 200),
 active boolean NOT NULL DEFAULT false,
 verified_at timestamptz NOT NULL
);
ALTER TABLE blue_spark.staff_phone_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.staff_phone_identities FORCE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.customer_phone_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.customer_phone_identities FORCE ROW LEVEL SECURITY;
-- No direct grants on identity mapping tables or on encrypted phone columns.
CREATE OR REPLACE FUNCTION blue_spark.staff_phone_session(phone_digest bytea)
RETURNS TABLE(staff_id uuid,display_name text,role text,branch_id uuid,branch_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.id,s.display_name,g.role,g.branch_id,b.name
 FROM blue_spark.staff s JOIN blue_spark.staff_phone_identities i ON i.staff_id=s.id
 JOIN blue_spark.staff_grants g ON g.staff_id=s.id
 LEFT JOIN blue_spark.branches b ON b.id=g.branch_id
 WHERE s.provider_subject=nullif(current_setting('bs.actor_subject',true),'')
 AND s.active AND s.mfa_enrolled AND s.deactivated_at IS NULL AND i.active
 AND i.phone_lookup_hmac=phone_digest AND g.active AND g.revoked_at IS NULL
 AND (g.branch_id IS NULL OR b.active)
 ORDER BY g.role,b.name
$$;
REVOKE ALL ON FUNCTION blue_spark.staff_phone_session(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blue_spark.staff_phone_session(bytea) TO blue_spark_app;

CREATE OR REPLACE FUNCTION blue_spark.customer_phone_session(phone_digest bytea)
RETURNS TABLE(customer_id uuid,reference text,full_name text,branch_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT c.id,c.reference,c.full_name,b.name
 FROM blue_spark.customer_phone_identities i
 JOIN blue_spark.customers c ON c.id=i.customer_id
 JOIN blue_spark.branches b ON b.id=c.branch_id
 WHERE i.provider_subject=nullif(current_setting('bs.actor_subject',true),'')
 AND i.active AND b.active AND c.phone_verified_at IS NOT NULL AND c.phone_lookup_hmac=phone_digest
$$;
REVOKE ALL ON FUNCTION blue_spark.customer_phone_session(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blue_spark.customer_phone_session(bytea) TO blue_spark_app;
COMMIT;
