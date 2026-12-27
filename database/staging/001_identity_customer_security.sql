-- Blue Spark: staging-only identity and customer storage.
-- DO NOT run against production until DB owners, key management and audited services are reviewed.
-- Production API role must NEVER own these tables or have BYPASSRLS.
BEGIN;
CREATE SCHEMA IF NOT EXISTS blue_spark;
DO $$
BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='blue_spark_app') THEN
  CREATE ROLE blue_spark_app NOLOGIN NOBYPASSRLS;
END IF; END $$;

CREATE TABLE IF NOT EXISTS blue_spark.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK(code ~ '^[A-Z0-9_-]{2,24}$'),
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 160),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS blue_spark.staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_subject text NOT NULL UNIQUE CHECK(length(provider_subject) BETWEEN 5 AND 200),
  email text NOT NULL UNIQUE CHECK(length(email) BETWEEN 5 AND 254),
  display_name text NOT NULL CHECK(length(trim(display_name)) BETWEEN 3 AND 160),
  active boolean NOT NULL DEFAULT false,
  mfa_enrolled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  deactivated_at timestamptz,
  CHECK(NOT active OR (mfa_enrolled AND deactivated_at IS NULL))
);
CREATE TABLE IF NOT EXISTS blue_spark.staff_grants (
  staff_id uuid NOT NULL REFERENCES blue_spark.staff(id),
  branch_id uuid REFERENCES blue_spark.branches(id),
  role text NOT NULL CHECK(role IN
   ('SUPER_ADMIN','HEAD_OFFICE','BRANCH_MANAGER','ORIGINATOR','CASHIER','TREASURY','AUDITOR')),
  active boolean NOT NULL DEFAULT false,
  granted_by uuid REFERENCES blue_spark.staff(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CHECK((role IN ('SUPER_ADMIN','HEAD_OFFICE','AUDITOR') AND branch_id IS NULL)
   OR (role NOT IN ('SUPER_ADMIN','HEAD_OFFICE','AUDITOR') AND branch_id IS NOT NULL)),
  CHECK(NOT active OR revoked_at IS NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_blue_spark_grant
 ON blue_spark.staff_grants(staff_id,coalesce(branch_id,'00000000-0000-0000-0000-000000000000'::uuid),role);
CREATE UNIQUE INDEX IF NOT EXISTS uq_blue_spark_bootstrap_super_admin
 ON blue_spark.staff_grants((1)) WHERE role='SUPER_ADMIN' AND active;

CREATE TABLE IF NOT EXISTS blue_spark.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES blue_spark.branches(id),
  reference text NOT NULL UNIQUE CHECK(reference ~ '^[A-Z0-9][A-Z0-9_-]{5,49}$'),
  full_name text NOT NULL CHECK(length(trim(full_name)) BETWEEN 3 AND 180),
  business_type text NOT NULL CHECK(length(trim(business_type)) BETWEEN 3 AND 100),
  phone_ciphertext bytea NOT NULL CHECK(octet_length(phone_ciphertext)>20),
  phone_lookup_hmac bytea NOT NULL CHECK(octet_length(phone_lookup_hmac)=32),
  phone_verified_at timestamptz,
  identity_ciphertext bytea,
  created_by uuid NOT NULL REFERENCES blue_spark.staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
  UNIQUE(id,branch_id),
  UNIQUE(phone_lookup_hmac,branch_id)
);
CREATE INDEX IF NOT EXISTS idx_blue_spark_customers_branch ON blue_spark.customers(branch_id,created_at DESC);

CREATE TABLE IF NOT EXISTS blue_spark.guarantors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  full_name text NOT NULL CHECK(length(trim(full_name)) BETWEEN 3 AND 180),
  phone_ciphertext bytea NOT NULL CHECK(octet_length(phone_ciphertext)>20),
  phone_lookup_hmac bytea NOT NULL CHECK(octet_length(phone_lookup_hmac)=32),
  relationship text NOT NULL CHECK(length(trim(relationship)) BETWEEN 2 AND 100),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(customer_id,branch_id) REFERENCES blue_spark.customers(id,branch_id)
);
CREATE INDEX IF NOT EXISTS idx_blue_spark_guarantors_branch ON blue_spark.guarantors(branch_id,customer_id);

CREATE TABLE IF NOT EXISTS blue_spark.staff_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invited_email text NOT NULL CHECK(length(invited_email) BETWEEN 5 AND 254),
  invited_role text NOT NULL CHECK(invited_role IN
   ('SUPER_ADMIN','HEAD_OFFICE','BRANCH_MANAGER','ORIGINATOR','CASHIER','TREASURY','AUDITOR')),
  branch_id uuid REFERENCES blue_spark.branches(id),
  token_hash bytea NOT NULL UNIQUE CHECK(octet_length(token_hash)=32),
  issued_by uuid REFERENCES blue_spark.staff(id),
  expires_at timestamptz NOT NULL,
  redeemed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK((invited_role IN ('SUPER_ADMIN','HEAD_OFFICE','AUDITOR') AND branch_id IS NULL)
   OR (invited_role NOT IN ('SUPER_ADMIN','HEAD_OFFICE','AUDITOR') AND branch_id IS NOT NULL)),
  CHECK(NOT (redeemed_at IS NOT NULL AND cancelled_at IS NOT NULL)),
  CHECK(expires_at <= created_at + interval '20 minutes')
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_blue_spark_one_bootstrap_invitation
 ON blue_spark.staff_invitations((1)) WHERE invited_role='SUPER_ADMIN' AND redeemed_at IS NULL AND cancelled_at IS NULL;

CREATE TABLE IF NOT EXISTS blue_spark.customer_login_challenges (
  id uuid PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES blue_spark.customers(id),
  code_hmac bytea NOT NULL CHECK(octet_length(code_hmac)=32),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  failed_attempts smallint NOT NULL DEFAULT 0 CHECK(failed_attempts BETWEEN 0 AND 5),
  CHECK(expires_at <= created_at+interval '5 minutes')
);
CREATE INDEX IF NOT EXISTS idx_blue_spark_otp_subject ON blue_spark.customer_login_challenges(customer_id,created_at DESC);

CREATE TABLE IF NOT EXISTS blue_spark.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_staff_id uuid REFERENCES blue_spark.staff(id),
  event_type text NOT NULL CHECK(length(event_type) BETWEEN 3 AND 100),
  object_type text NOT NULL CHECK(length(object_type) BETWEEN 3 AND 100),
  object_id uuid,
  branch_id uuid REFERENCES blue_spark.branches(id),
  request_id uuid NOT NULL,
  detail_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  happened_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION blue_spark.forbid_audit_mutation() RETURNS trigger
 LANGUAGE plpgsql SET search_path=pg_catalog AS $$
 BEGIN RAISE EXCEPTION 'Audit records are append-only'; END $$;
DROP TRIGGER IF EXISTS audit_immutable ON blue_spark.audit_events;
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON blue_spark.audit_events
 FOR EACH ROW EXECUTE FUNCTION blue_spark.forbid_audit_mutation();

-- The ONLY membership test uses the server-provided subject matched to ACTIVE DB grants.
-- The backend MUST set bs.actor_subject with SET LOCAL *after* validating OIDC signatures,
-- issuer, audience and MFA. End users must never connect directly to the DB.
CREATE OR REPLACE FUNCTION blue_spark.can_read_branch(target_branch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1 FROM blue_spark.staff s
    JOIN blue_spark.staff_grants g ON g.staff_id=s.id
    JOIN blue_spark.branches b ON b.id=target_branch
    WHERE s.provider_subject=nullif(current_setting('bs.actor_subject',true),'')
      AND s.active AND s.mfa_enrolled AND s.deactivated_at IS NULL
      AND g.active AND g.revoked_at IS NULL AND b.active
      AND (g.branch_id=target_branch OR
          (g.branch_id IS NULL AND g.role IN ('SUPER_ADMIN','HEAD_OFFICE','AUDITOR')))
  )
$$;
REVOKE ALL ON FUNCTION blue_spark.can_read_branch(uuid) FROM PUBLIC;
GRANT USAGE ON SCHEMA blue_spark TO blue_spark_app;
GRANT EXECUTE ON FUNCTION blue_spark.can_read_branch(uuid) TO blue_spark_app;
GRANT SELECT ON blue_spark.customers,blue_spark.guarantors TO blue_spark_app;
-- Never give the app role direct SELECT of raw staff auth records, invitation tokens or OTPs.
-- Domain writes will use carefully reviewed, audited stored procedures and explicit grants.

ALTER TABLE blue_spark.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.customers FORCE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.guarantors ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.guarantors FORCE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.staff FORCE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.staff_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.staff_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.staff_invitations FORCE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.customer_login_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.customer_login_challenges FORCE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.audit_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_branch_read ON blue_spark.customers;
CREATE POLICY customer_branch_read ON blue_spark.customers FOR SELECT TO blue_spark_app
 USING (blue_spark.can_read_branch(branch_id));
DROP POLICY IF EXISTS guarantor_branch_read ON blue_spark.guarantors;
CREATE POLICY guarantor_branch_read ON blue_spark.guarantors FOR SELECT TO blue_spark_app
 USING (blue_spark.can_read_branch(branch_id));
COMMIT;
