# Blue Spark lending system — security, workflow and activation guide

**As of 27 December 2026: DEVELOPMENT PREVIEW ONLY.**
The public pages and downloads use synthetic fixtures and browser-local simulated transitions. Kotlin modules are pure, tested domain logic: they do not post, authorize or persist real money or customer records. The operational PostgreSQL model is a design blueprint and has not been applied.

## Delivered V0.4 foundation

The Loan Operations Lab (https://blue-spark-web-production.up.railway.app/operations) provides responsive desktop/phone branch, role and loan views, processing stages, demo approvals, illustrative collections, weekly schedules, loan closure simulation and browser-only event history. Role switching is NOT authentication or real authorization.

**Kotlin finance and business controls**

- LoanLifecycle: branch-specific staff responsibilities; maker, Branch Manager and independent Head Office reviews; final approval before a disbursement reference; optimistic concurrency; duplicate payment reference rejection; pending cheques; approval-based reversals; closure constraints.
- FinancialControls: overdue-only annual penalty policy with grace days; precise integer-pesewa double-entry journal validation.
- OperationalControls: registration metadata checks, document size/MIME/object-key policy, SMS consent and templates, arrears bucket/late-day arithmetic, and cash/MoMo/bank/cheque reconciliation.
- RepaymentScheduleEngine: four weekly instalments per contractual month, actual disbursement date + seven days, month-anchored monthly dues, and reconciled principal/interest/running balances.

These rules are independently tested in GitHub Actions, but they are not yet bound to real database transactions.

**Current API guard**

Spring Security denies ALL API paths except public demo-only health, quotes and schedules. Cookie login, HTTP Basic, and unrestricted operational endpoints are disabled. The Next.js frontend blocks framing, restricts unnecessary browser capabilities, sets nosniff, and avoids indexing the public demo. These are safeguards, not a security certification.

## PostgreSQL schema (NOT executed)

See database/design/2026-12-secure-operations-blueprint.sql. It specifies staff identity-provider subjects, branches and branch grants; customers, guarantors and documents; loan products, applications, approvals, disbursements and schedules; collections, cheques and reversals; collateral movements; double-entry ledger; audit events; SMS outbox; export jobs.

The proposed schema includes composite branch foreign keys, idempotency constraints, state checks, integer pesewas and row-level security with NO permissive policies. Consequently it is default-deny and deliberately not connected to the public development demo.

**Do not deploy this design into production as a migration.** The ledger requires an independently reviewed atomic posting procedure and historical immutability guarantees. The current SQL under services/api/src/main/resources/db/migration is also a draft, not an activated migration.

## Essential go-live gates

1. Confirm lending licensing and applicable Ghana disclosures, penalty, interest and collateral rules.
2. Set up company-owned OIDC login, enforced MFA, provisioned staff identities, disabled-account handling and secure session management.
3. Implement server-side branch and role verification; approvals must require genuinely distinct identities and signed audit events.
4. Review migrations in a separated staging environment and enforce row-level policies, immutable audit trails, optimistic locking and concurrency tests.
5. Build a transactional double-entry financial ledger, unique idempotency keys, receipts, verified cheque clearing and two-person reversals; do not expose money posting until independent reconciliation passes.
6. Protect customer KYC, identity numbers, uploaded files and guarantor information with encryption, malware scanning, private object storage, controlled retention and legal review.
7. Use an approved organization-owned Arkesel sender ID and credentials for consent-checked SMS, delivery callbacks, outbox retries and opt-out management.
8. Build daily cashier and bank/MoMo/cheque reconciliation with manager-approved exception handling.
9. Make whole-business exports audited, branch-filtered and Head Office approved; encrypt stored artifacts and expire or revoke access links.
10. Run automated builds, financial property tests, vulnerability scans, backup restore drills, staff acceptance testing, external security review and a signed production-release checklist.

## Implementation order

CURRENT: Responsive demo dashboard, interactive loan operations simulator, dated quotes and schedules, Export & Intelligence Center, Kotlin business rules, protected draft data model.

NEXT: Identity/MFA and validated staff directory; staging database migration with correct RLS; authenticated customer/guarantor registration; persisted loan applications and independent approval events. Then signed loan policies, transactional disbursement, ledger-backed collections, collateral release, reconciliation, SMS, document storage and approved exports from real records.

No customer data, real SMS, disbursement or collections should be turned on in Railway before these controls are actually enforced.
