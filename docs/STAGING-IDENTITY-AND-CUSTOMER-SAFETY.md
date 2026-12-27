# Blue Spark — protected customer and identity staging milestone

**Status: implemented as an isolated staging database schema and Kotlin policies, not activated in Railway production.**

## What is implemented

- `database/staging/001_identity_customer_security.sql`: versioned staging schema for branches, staff identities, active staff grants, customers, guarantors, invitation token digests, customer OTP challenge HMACs and immutable audit events.
- PostgreSQL row-level security with `FORCE ROW LEVEL SECURITY` on confidential tables. The application role receives **SELECT only** on customers and guarantors. No direct staff/OTP/invitation table access and no customer write grants.
- Customer phone numbers and identity material are represented as **ciphertext** with a lookup HMAC, not readable unencrypted numbers. Production needs envelope encryption, key rotation, immutable audit and a verified KMS; encryption code is not yet activated.
- All staff data access requires a verified provider subject, an active staff account, enrolled MFA and an active grant to the requested branch. A Head Office/auditor scoped grant may read multiple branches.
- A partial unique index restricts active Super Administrator grants to one bootstrap account. There is **no** default admin account/password.
- `database/staging/verify_branch_isolation.sql`: checks anonymous, wrong-branch and disabled-identity denial; permitted branch reads; Head Office visibility; restriction of staff, invite and OTP tables. Each GitHub Actions database job runs a new disposable PostgreSQL 16 instance.
- `StaffJwtRequirements` and `OperationalApiSecurity`: an opt-in Spring Resource Server that validates JWT issuer, audience, subject and strong MFA proof before using staff endpoints. The existing public sample API remains in default-deny demonstration mode.
- `PrivacyAndExportPolicies`: whole-business/personal-data exports require an independent Head Office reviewer; branch staff cannot request unassigned branches. Customer account statements can only be projected for the verified owner within an active OTP session.
- `MessagingSecurity`: phone redaction, purpose/consent checks, callback signature building blocks and rate-limited message intent. Provider-specific transport and replay-event persistence remain unimplemented.

## What must happen before enabling the staff database

1. Verify the company's Bank of Ghana classification, legal company identity and governance owners.
2. Configure a company-owned OIDC identity provider, its trusted **HTTPS issuer**, **audience**, required hardware/passkey or other strong MFA, and staff subject mapping.
3. Use a distinct non-owner PostgreSQL runtime login that cannot bypass RLS, and ensure only the backend sets the transaction-local `bs.actor_subject` from a validated token.
4. Review the SQL migration, grants, RLS helper functions, encryption implementation, document storage, restore procedures, operational audit and data-protection policies. Run on **staging** first, never the connected production Postgres.
5. Implement audited, transactional customer/guarantor creation/update functions with optimistic versions and an independently tested staff-grant checker. Read-only RLS alone is not a full customer management service.
6. Build the invitation delivery worker (signed and single-use links, authenticated first-admin provisioning, no weak passwords), email/SMS provider adapter and OTP delivery with cross-device rate limiting and replay prevention.
7. Implement journal-backed lending mutations, reconciled receipts, Head Office approvals, scope-filtered export jobs and secure private documents. Conduct end-to-end and adversarial tests before any live business data.

## Required safety flags

Current Railway configuration has operational financial posting and real customer processing disabled. Leave these disabled until each activation gate passes.

`BLUE_SPARK_OIDC_ISSUER` and `BLUE_SPARK_OIDC_AUDIENCE` must come from a verified company-owned identity provider, never a placeholder. The OIDC security configuration is conditional and should fail startup if operational access is switched on without required issuer/audience configuration.

Do not copy secrets, phone lists or customer identity documents from Chalin, Monic09 or KOFAD. No third-party credentials should be included in GitHub source, pull request comments or public builds.

## Key quality commands

GitHub Actions automatically runs:

- Kotlin `gradle test --no-daemon` for loan, penalty, identity, OTP and export policies.
- Next.js `npm run typecheck`, `npm run build`, report archive integrity and navigation tests.
- PostgreSQL 16 staging schema creation and `verify_branch_isolation.sql` under a temporary database.

Do not interpret successful unit tests as confirmation that live identity onboarding, customer accounts or money posting are operational.
