# Blue Spark foundation gates

**Version:** V0.10.0 · **Status:** development preview. Not authorised for live lending, SMS dispatch, or money movement.

## In the repository now
- Separate company, staff and customer portals, with phone-normalised sign-in screens.
- OIDC session, activation and recovery hooks. They stay closed until Blue Spark's own issuer, audience and session key are set in Railway.
- Arkesel delivery hook with replay protection. Transport stays off until Blue Spark's own sender ID and credentials exist.
- Staging PostgreSQL identity, registration and phone schema, exercised only in CI.
- Integer-pesewa quotes, dated schedules, penalties, collections lifecycle and maker-checker rules.
- V0.10 servicing engine: horizontal allocation, partial receipts, rejected or suspense overpayments, contractual and rebated early settlement, reducing-balance accrual, refinance and top-up cash identity, portfolio-at-risk, and balanced draft journals. Nothing is posted.

## Still required before any live loan
1. Company-owned identity provider, first administrator, MFA for staff, and a proven activation and recovery drill.
2. Approved product catalogue: rates, fees, penalties, allocation order and settlement rules. The software must not invent these.
3. Reviewed staging migration, row-level security, and a transactional ledger that posts the draft journals atomically.
4. Blue Spark Arkesel account. Do not reuse another company's SMS credentials.
5. Backups, a tested restore, and an independent security review.
6. Confirmation of the Ghanaian licensing, disclosure, penalty and data-protection rules that apply to this institution.

See `docs/ROADMAP.md`, `docs/COMPLETED-FEATURES.md` and `docs/PRODUCTION-READINESS.md`.
