-- Reservation ledger for activation/recovery only. Never stores phone plaintext or OTP.
BEGIN;
CREATE TABLE IF NOT EXISTS blue_spark.identity_sms_reservations(
 request_id uuid PRIMARY KEY, phone_digest bytea NOT NULL CHECK(octet_length(phone_digest)=32),
 audience text NOT NULL CHECK(audience IN ('staff','customer')),
 purpose text NOT NULL CHECK(purpose IN ('activation','recovery')),
 reserved_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_sms_phone_time ON blue_spark.identity_sms_reservations(phone_digest,reserved_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_time ON blue_spark.identity_sms_reservations(reserved_at DESC);
ALTER TABLE blue_spark.identity_sms_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE blue_spark.identity_sms_reservations FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION blue_spark.reserve_identity_sms(request_key uuid,digest bytea,target_audience text,target_purpose text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE eligible boolean; now_at timestamptz:=clock_timestamp();
BEGIN
 IF request_key IS NULL OR digest IS NULL OR octet_length(digest)<>32 OR target_audience IS NULL OR target_purpose IS NULL
 OR target_audience NOT IN ('staff','customer') OR target_purpose NOT IN ('activation','recovery') THEN RETURN false; END IF;
 -- Serialize reservations to make both global and per-phone quotas atomic.
 PERFORM pg_advisory_xact_lock(61493722);
 IF target_audience='staff' THEN
  SELECT EXISTS(SELECT 1 FROM blue_spark.staff_phone_identities i JOIN blue_spark.staff s ON s.id=i.staff_id
   WHERE i.phone_lookup_hmac=digest AND i.active AND s.deactivated_at IS NULL
   AND (target_purpose='activation' OR (s.active AND s.mfa_enrolled))) INTO eligible;
 ELSE
  SELECT EXISTS(SELECT 1 FROM blue_spark.customers c JOIN blue_spark.branches b ON b.id=c.branch_id
   WHERE c.phone_lookup_hmac=digest AND b.active AND (target_purpose='activation' OR
   (c.phone_verified_at IS NOT NULL AND EXISTS(SELECT 1 FROM blue_spark.customer_phone_identities i WHERE i.customer_id=c.id AND i.active)))) INTO eligible;
 END IF;
 IF NOT eligible THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM blue_spark.identity_sms_reservations WHERE request_id=request_key)
 OR EXISTS(SELECT 1 FROM blue_spark.identity_sms_reservations WHERE phone_digest=digest AND reserved_at>now_at-interval '60 seconds')
 OR (SELECT count(*) FROM blue_spark.identity_sms_reservations WHERE phone_digest=digest AND reserved_at>now_at-interval '1 hour')>=5
 OR (SELECT count(*) FROM blue_spark.identity_sms_reservations WHERE reserved_at>now_at-interval '1 hour')>=60
 THEN RETURN false; END IF;
 INSERT INTO blue_spark.identity_sms_reservations(request_id,phone_digest,audience,purpose,reserved_at)
 VALUES(request_key,digest,target_audience,target_purpose,now_at);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION blue_spark.reserve_identity_sms(uuid,bytea,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blue_spark.reserve_identity_sms(uuid,bytea,text,text) TO blue_spark_app;
COMMIT;
