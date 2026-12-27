# Blue Spark distinct portals and production acceptance

## Preview origins
- Company access chooser: https://blue-spark-web-production.up.railway.app
- Staff login: https://blue-spark-staff-production.up.railway.app
- Customer login: https://blue-spark-customer-production.up.railway.app
- Staff and customer sessions must be host-only (never wildcard domain cookies); browser redirects only for GET/HEAD, no form bodies or query credentials cross origins. The public demo is not authentication. No real personal records or financial posting may be enabled.

## Research and design references
- KOFAD `core/domain_middleware.py`: canonical company/market/staff addresses and refusal of cross-origin writes.
- Chalin03 `frontend/functions/_middleware.js`: separate sector/staff origin routing, no-store and noindex for staff.
- Apache Fineract documentation https://fineract.apache.org/docs/stable/ and loan origination https://github.com/apache/fineract-loan-origination: explicit state transitions, distinct approval and execution, loan schedule regeneration and accounting.
- OWASP https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html and https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html: default-deny authorization, transaction-specific approval and execution guard.
- Ghana Bank of Ghana Cyber and Information Security Directive: https://www.bog.gov.gh/wp-content/uploads/2020/06/Cyber-Information-Security-Directive-2026.pdf. Obtain qualified review of applicability, lending product disclosures, data protection and retention before launch.

## Acceptance checklist — no simulated feature is considered production-ready
1. Staff: company-owned OIDC provider, MFA, invitation activation, revocation, recovery, host-only secure session, session expiry, server-side grants and branch scope.
2. Customer: verified phone ownership, provider-backed OTP, rate limits, expiry, one-time use, non-enumerating errors, customer-only account data and consent.
3. Registration/KYC and guarantors: persistent encrypted data, consent, duplicate checks, independent review, immutable audit, document access controls.
4. Application: capture versioned product/terms and server-calculated quote; originator submits; manager recommends; independent head office approves/rejects; treasury/cashier confirms external disbursement only against approval. Bind quote and policy snapshot to approval. Prevent concurrent writes and replay.
5. Financial engine: integer pesewas or exact decimal; rounding reconciliation; actual due dates, allocation policy, outstanding principal/interest/fees, capped contractual penalties, overdue/arrears, settlement, collateral liabilities and refunds, top-up, write-off and independent reversal. Reconcile full installment sums to contractual amounts.
6. Posting: transactional double-entry ledger, unique external reference across accounts and channels, atomic journal and entity writes, reconciliation, idempotent integrations and reversal journals (never overwrite settled history).
7. Staff role matrix and customer ownership must be checked in backend/database; frontend restrictions are not authorization. CI tests: deny cross-branch access, forbidden state changes, stale version, duplicate payment, broken access, refund/reversal races and schedule precision.
8. Operational readiness: backups and restore drills, alerts, audit exports, incident plan, security review and penetration testing, end-to-end UAT with fictional data only.
9. Corporate domains: attach only verified company-owned domains; keep Railway preview origins until the owner provides a domain/DNS zone. Run host-boundary, login and TLS smoke tests after cutover.

## Status
This stage adds distinct preview portal routing, visible login entry points, official artwork with transparent exterior clipping, a corrected sample installment schedule and additional lifecycle guards. It does not implement live identity, SMS, database writes, payment posting or full accounting integration. Existing Kotlin calculators and domain tests are foundations, not legal or financial certification.
