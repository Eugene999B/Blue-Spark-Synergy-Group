-- BLUE SPARK SECURE OPERATIONS SCHEMA - DESIGN BLUEPRINT, NOT AN EXECUTED MIGRATION
-- IMPORTANT: Do NOT deploy this schema against production until authentication, privacy,
-- access policy, ledger closing rules, migration review and restore drills are complete.
-- Dates: TIMESTAMPTZ in UTC; business dates: DATE in Africa/Accra. Money: integer pesewas.
BEGIN;
CREATE SCHEMA IF NOT EXISTS blue_spark;

CREATE TABLE IF NOT EXISTS blue_spark.branches (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), code VARCHAR(24) NOT NULL UNIQUE,
 name VARCHAR(160) NOT NULL, active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS blue_spark.staff_identities (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), provider_subject VARCHAR(255) UNIQUE NOT NULL,
 display_name VARCHAR(160) NOT NULL, active BOOLEAN NOT NULL DEFAULT false,
 role VARCHAR(30) NOT NULL CHECK(role IN ('ORIGINATOR','BRANCH_MANAGER','HEAD_OFFICE','CASHIER','TREASURY','AUDITOR')),
 mfa_required BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS blue_spark.staff_branches (
 staff_id UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 active BOOLEAN NOT NULL DEFAULT false,
 PRIMARY KEY(staff_id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.customers (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 reference VARCHAR(42) NOT NULL UNIQUE, full_name VARCHAR(220) NOT NULL,
 business_name VARCHAR(220), business_type VARCHAR(100),
 phone_e164 VARCHAR(20), address_text TEXT, verification_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
 created_by UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), revised_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.guarantors (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 customer_id UUID NOT NULL, full_name VARCHAR(220) NOT NULL,
 phone_e164 VARCHAR(20), relationship VARCHAR(100), verification_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,branch_id) REFERENCES blue_spark.customers(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.loan_products (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), code VARCHAR(45) NOT NULL UNIQUE,
 name VARCHAR(160) NOT NULL, active BOOLEAN NOT NULL DEFAULT false,
 interest_method VARCHAR(20) NOT NULL CHECK(interest_method IN ('FLAT','REDUCING')),
 annual_interest_pct NUMERIC(12,6) NOT NULL CHECK(annual_interest_pct BETWEEN 0 AND 100),
 payment_frequency VARCHAR(16) NOT NULL CHECK(payment_frequency IN ('WEEKLY','MONTHLY')),
 min_term_months SMALLINT NOT NULL CHECK(min_term_months>0),
 max_term_months SMALLINT NOT NULL CHECK(max_term_months>=min_term_months),
 policy_version VARCHAR(80) NOT NULL, four_week_months BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS blue_spark.loan_applications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 customer_id UUID NOT NULL, product_id UUID NOT NULL REFERENCES blue_spark.loan_products(id),
 reference VARCHAR(65) UNIQUE NOT NULL, purpose TEXT NOT NULL,
 principal_pesewas BIGINT NOT NULL CHECK(principal_pesewas>0),
 contracted_repayment_pesewas BIGINT NOT NULL CHECK(contracted_repayment_pesewas>=principal_pesewas),
 term_months SMALLINT NOT NULL CHECK(term_months>0),
 loan_terms_snapshot JSONB NOT NULL,
 status VARCHAR(25) NOT NULL DEFAULT 'DRAFT' CHECK(status IN
 ('DRAFT','SUBMITTED','BRANCH_RECOMMENDED','APPROVED','REJECTED','DISBURSED','CLOSED')),
 version BIGINT NOT NULL DEFAULT 0 CHECK(version>=0),
 originator_id UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 manager_id UUID REFERENCES blue_spark.staff_identities(id),
 head_office_id UUID REFERENCES blue_spark.staff_identities(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), revised_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(manager_id IS NULL OR manager_id<>originator_id),
 CHECK(head_office_id IS NULL OR head_office_id<>originator_id),
 CHECK(head_office_id IS NULL OR manager_id IS NULL OR head_office_id<>manager_id),
 FOREIGN KEY(customer_id,branch_id) REFERENCES blue_spark.customers(id,branch_id),
 UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.loan_guarantors (
 application_id UUID NOT NULL REFERENCES blue_spark.loan_applications(id),
 guarantor_id UUID NOT NULL REFERENCES blue_spark.guarantors(id),
 PRIMARY KEY(application_id,guarantor_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.approval_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), application_id UUID NOT NULL REFERENCES blue_spark.loan_applications(id),
 step VARCHAR(25) NOT NULL, decision VARCHAR(24) NOT NULL, actor_id UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 from_status VARCHAR(25) NOT NULL, to_status VARCHAR(25) NOT NULL,
 note TEXT NOT NULL CHECK(length(note)<=3000),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_approval_application_time ON blue_spark.approval_events(application_id,occurred_at);
CREATE TABLE IF NOT EXISTS blue_spark.disbursements (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), application_id UUID NOT NULL UNIQUE REFERENCES blue_spark.loan_applications(id),
 branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 amount_pesewas BIGINT NOT NULL CHECK(amount_pesewas>0),
 channel VARCHAR(20) NOT NULL CHECK(channel IN ('CASH','MOMO','BANK_TRANSFER','CHEQUE')),
 external_reference VARCHAR(120) NOT NULL UNIQUE, authorized_by UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 disbursed_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(application_id,branch_id) REFERENCES blue_spark.loan_applications(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.repayment_schedules (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), application_id UUID NOT NULL REFERENCES blue_spark.loan_applications(id),
 instalment_number SMALLINT NOT NULL CHECK(instalment_number>0), due_date DATE NOT NULL,
 principal_pesewas BIGINT NOT NULL CHECK(principal_pesewas>=0),
 interest_pesewas BIGINT NOT NULL CHECK(interest_pesewas>=0),
 fee_pesewas BIGINT NOT NULL DEFAULT 0 CHECK(fee_pesewas>=0),
 scheduled_balance_pesewas BIGINT NOT NULL CHECK(scheduled_balance_pesewas>=0),
 UNIQUE(application_id,instalment_number)
);
CREATE TABLE IF NOT EXISTS blue_spark.collections (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), application_id UUID NOT NULL REFERENCES blue_spark.loan_applications(id),
 branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 channel VARCHAR(20) NOT NULL CHECK(channel IN ('CASH','MOMO','BANK_TRANSFER','CHEQUE')),
 amount_pesewas BIGINT NOT NULL CHECK(amount_pesewas>0),
 external_reference VARCHAR(120) NOT NULL UNIQUE, idempotency_key UUID NOT NULL UNIQUE,
 state VARCHAR(25) NOT NULL CHECK(state IN ('PENDING_CLEARANCE','POSTED','REVERSED')),
 receipt_reference VARCHAR(90) UNIQUE,
 cashier_id UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 cleared_by UUID REFERENCES blue_spark.staff_identities(id),
 received_at TIMESTAMPTZ NOT NULL, posted_at TIMESTAMPTZ,
 FOREIGN KEY(application_id,branch_id) REFERENCES blue_spark.loan_applications(id,branch_id),
 CHECK(cleared_by IS NULL OR cleared_by<>cashier_id)
);
CREATE INDEX IF NOT EXISTS idx_collection_branch_time ON blue_spark.collections(branch_id,received_at DESC);
CREATE TABLE IF NOT EXISTS blue_spark.reversal_requests (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), collection_id UUID NOT NULL REFERENCES blue_spark.collections(id),
 requested_by UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 reason VARCHAR(3000) NOT NULL, approved_by UUID REFERENCES blue_spark.staff_identities(id),
 approval_at TIMESTAMPTZ, requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(approved_by IS NULL OR approved_by<>requested_by)
);
CREATE TABLE IF NOT EXISTS blue_spark.collateral_movements (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), application_id UUID NOT NULL REFERENCES blue_spark.loan_applications(id),
 kind VARCHAR(20) NOT NULL CHECK(kind IN ('HELD','APPLIED','REFUNDED')),
 amount_pesewas BIGINT NOT NULL CHECK(amount_pesewas>0),
 authorized_by UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 reference VARCHAR(120) NOT NULL UNIQUE, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS blue_spark.ledger_accounts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 code VARCHAR(70) NOT NULL, name VARCHAR(180) NOT NULL,
 class VARCHAR(20) NOT NULL CHECK(class IN ('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE')),
 UNIQUE(branch_id,code), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.journal_entries (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 idempotency_key UUID NOT NULL UNIQUE, source_type VARCHAR(60) NOT NULL, source_id UUID NOT NULL,
 reference VARCHAR(120) UNIQUE NOT NULL, business_date DATE NOT NULL,
 state VARCHAR(12) NOT NULL DEFAULT 'DRAFT' CHECK(state IN ('DRAFT','POSTED')),
 created_by UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 posted_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(source_type,source_id), UNIQUE(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.journal_lines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), journal_id UUID NOT NULL,
 branch_id UUID NOT NULL, account_id UUID NOT NULL,
 debit_pesewas BIGINT NOT NULL DEFAULT 0 CHECK(debit_pesewas>=0),
 credit_pesewas BIGINT NOT NULL DEFAULT 0 CHECK(credit_pesewas>=0),
 CHECK((debit_pesewas>0 AND credit_pesewas=0) OR (credit_pesewas>0 AND debit_pesewas=0)),
 FOREIGN KEY(journal_id,branch_id) REFERENCES blue_spark.journal_entries(id,branch_id),
 FOREIGN KEY(account_id,branch_id) REFERENCES blue_spark.ledger_accounts(id,branch_id)
);
CREATE INDEX IF NOT EXISTS idx_journal_lines_journal ON blue_spark.journal_lines(journal_id);
-- CRITICAL: Before any real journal posting, implement a SECURITY DEFINER reviewed
-- posting function that serializes journal writes, validates sum(debit)=sum(credit)>0,
-- and atomically changes DRAFT to POSTED with the immutable audit entry. Reject
-- UPDATE/DELETE on POSTED entries and ALL historic journal lines at DB permission level.
CREATE TABLE IF NOT EXISTS blue_spark.audit_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID REFERENCES blue_spark.branches(id),
 actor_id UUID REFERENCES blue_spark.staff_identities(id),
 action VARCHAR(120) NOT NULL, entity_type VARCHAR(120) NOT NULL, entity_id UUID,
 event_context JSONB NOT NULL DEFAULT '{}'::jsonb,
 request_id UUID NOT NULL, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_event_time ON blue_spark.audit_events(occurred_at DESC);
CREATE TABLE IF NOT EXISTS blue_spark.documents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 customer_id UUID NOT NULL, object_key VARCHAR(600) UNIQUE NOT NULL,
 content_sha256 CHAR(64) NOT NULL CHECK(content_sha256~'^[a-f0-9]{64}$'),
 kind VARCHAR(70) NOT NULL, mime_type VARCHAR(140) NOT NULL, size_bytes BIGINT NOT NULL CHECK(size_bytes BETWEEN 1 AND 20000000),
 encrypted BOOLEAN NOT NULL DEFAULT true, status VARCHAR(20) NOT NULL DEFAULT 'QUARANTINED' CHECK(status IN ('QUARANTINED','APPROVED','REJECTED','DELETED')),
 uploaded_by UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,branch_id) REFERENCES blue_spark.customers(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.sms_outbox (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), branch_id UUID NOT NULL REFERENCES blue_spark.branches(id),
 customer_id UUID NOT NULL, category VARCHAR(70) NOT NULL, template_version VARCHAR(60) NOT NULL,
 payload_redacted JSONB NOT NULL, provider_reference VARCHAR(160),
 state VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','SENDING','DELIVERED','FAILED','CANCELLED')),
 idempotency_key UUID NOT NULL UNIQUE, retry_count SMALLINT NOT NULL DEFAULT 0 CHECK(retry_count BETWEEN 0 AND 10),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,branch_id) REFERENCES blue_spark.customers(id,branch_id)
);
CREATE TABLE IF NOT EXISTS blue_spark.export_jobs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), requested_by UUID NOT NULL REFERENCES blue_spark.staff_identities(id),
 authorized_by UUID REFERENCES blue_spark.staff_identities(id),
 branch_id UUID REFERENCES blue_spark.branches(id),
 scope VARCHAR(60) NOT NULL, format VARCHAR(10) NOT NULL CHECK(format IN ('PDF','XLSX','DOCX','CSV','ZIP')),
 purpose VARCHAR(500) NOT NULL, filters JSONB NOT NULL DEFAULT '{}'::jsonb,
 sensitive BOOLEAN NOT NULL DEFAULT false, state VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','APPROVED','DENIED','RUNNING','READY','EXPIRED','REVOKED')),
 object_key VARCHAR(600), sha256 CHAR(64), expires_at TIMESTAMPTZ,
 requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(NOT sensitive OR authorized_by IS NULL OR requested_by<>authorized_by)
);
-- RLS is fail-closed, with ZERO permissive policies. No table above should
-- be exposed to application code until verified staff OIDC sessions and a
-- trusted per-transaction branch context can be enforced by reviewed policies.
DO $$
DECLARE tbl TEXT;
BEGIN
 FOREACH tbl IN ARRAY ARRAY[
 'branches','staff_identities','staff_branches','customers','guarantors',
 'loan_products','loan_applications','loan_guarantors','approval_events',
 'disbursements','repayment_schedules','collections','reversal_requests',
 'collateral_movements','ledger_accounts','journal_entries','journal_lines',
 'audit_events','documents','sms_outbox','export_jobs'
 ] LOOP
   EXECUTE format('ALTER TABLE blue_spark.%I ENABLE ROW LEVEL SECURITY',tbl);
   EXECUTE format('ALTER TABLE blue_spark.%I FORCE ROW LEVEL SECURITY',tbl);
 END LOOP;
END $$;
COMMIT;
