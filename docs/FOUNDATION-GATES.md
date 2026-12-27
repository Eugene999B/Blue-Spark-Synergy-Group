# Blue Spark foundation: activation gates

This is a visible **development preview** with synthetic dashboard data and a public illustrative quotation endpoint only.

## Already designed
- Mobile navigation, desktop sidebar, responsive tables, dark branded shell and charts.
- Pure Kotlin interest calculations with BigDecimal and integer minor units.
- Four weekly instalments per contractual month, sum-preserving allocation and validations.
- Draft PostgreSQL structure for branches, customers, loan products, approvals, and ledger.

## NOT operational
- Staff identity or MFA, authorization, secure sessions, branch isolation.
- Loan origination, final approvals, disbursement, collections, collateral handling.
- Real dashboard data, messaging, file uploads, reconciliation, real reporting.
- Database migrations and loan ledger (SQL file is illustrative only).

## Launch requirements
1. Confirm business and Ghana licensing/regulatory rules, including annual rate and penalty treatment.
2. Protect the source repository; never store credentials or customer PII.
3. Implement authentication/MFA, authorized branch access, independent maker-checker approvals and audit.
4. Complete transactional PostgreSQL ledger, idempotent posting, reversal and reconciliation invariants.
5. Implement document privacy, safe SMS outbox, backups and tested restore drills.
6. Independent security review, verified migration plan, load/concurrency tests, and user acceptance.
7. Keep SMS and all money movement turned off until policies, provider keys and UAT are completed.

Railway environment is named production by default; this does not signify production readiness.
