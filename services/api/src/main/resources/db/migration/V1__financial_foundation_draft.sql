-- ARCHITECTURE DRAFT ONLY: not connected to the prototype API.
-- Before activation, add RLS, audit controls, permission checks, and verified financial policies.
CREATE TABLE branches (
 id UUID PRIMARY KEY, code VARCHAR(24) NOT NULL UNIQUE, name VARCHAR(160) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE customers (
 id UUID PRIMARY KEY, branch_id UUID NOT NULL REFERENCES branches(id), customer_number VARCHAR(40) NOT NULL UNIQUE,
 full_name VARCHAR(220) NOT NULL, phone_e164 VARCHAR(20), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE loan_products (
 id UUID PRIMARY KEY, code VARCHAR(40) NOT NULL UNIQUE, name VARCHAR(150) NOT NULL,
 interest_method VARCHAR(20) NOT NULL CHECK (interest_method IN ('FLAT','REDUCING')),
 annual_rate NUMERIC(12,6) NOT NULL CHECK (annual_rate >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE loans (
 id UUID PRIMARY KEY, branch_id UUID NOT NULL REFERENCES branches(id), customer_id UUID NOT NULL REFERENCES customers(id),
 product_id UUID NOT NULL REFERENCES loan_products(id), reference VARCHAR(60) NOT NULL UNIQUE,
 principal_pesewas BIGINT NOT NULL CHECK(principal_pesewas > 0),
 status VARCHAR(30) NOT NULL CHECK (status IN ('DRAFT','SUBMITTED','BRANCH_REVIEW','HO_REVIEW','APPROVED','REJECTED','DISBURSED','CLOSED')),
 terms_snapshot JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE approval_events (
 id UUID PRIMARY KEY, loan_id UUID NOT NULL REFERENCES loans(id), actor_id UUID NOT NULL,
 previous_status VARCHAR(30) NOT NULL, next_status VARCHAR(30) NOT NULL, reason TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE ledger_accounts (
 id UUID PRIMARY KEY, branch_id UUID NOT NULL REFERENCES branches(id), code VARCHAR(70) NOT NULL,
 type VARCHAR(20) NOT NULL CHECK (type IN ('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE')),
 UNIQUE(branch_id,code)
);
CREATE TABLE journal_entries (
 id UUID PRIMARY KEY, branch_id UUID NOT NULL REFERENCES branches(id),
 business_date DATE NOT NULL, source_type VARCHAR(60) NOT NULL, source_id UUID NOT NULL,
 idempotency_key UUID NOT NULL UNIQUE, posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE (source_type,source_id)
);
CREATE TABLE journal_lines (
 id UUID PRIMARY KEY, journal_entry_id UUID NOT NULL REFERENCES journal_entries(id),
 account_id UUID NOT NULL REFERENCES ledger_accounts(id),
 debit_pesewas BIGINT NOT NULL DEFAULT 0 CHECK(debit_pesewas >= 0),
 credit_pesewas BIGINT NOT NULL DEFAULT 0 CHECK(credit_pesewas >= 0),
 CHECK ((debit_pesewas > 0 AND credit_pesewas = 0) OR (credit_pesewas > 0 AND debit_pesewas = 0))
);
-- Planned posting procedure must enforce balance of debits/credits, immutable journal,
-- atomic audit evidence, branch access and idempotency.
