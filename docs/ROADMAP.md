# Roadmap

Continue on `feature/enterprise-foundation`. Do not rebuild the portals or replace Kotlin financial math with a second implementation.

## V0.10 — done in this increment
Servicing mathematics and balanced journal drafts, with tests. Staff calculator at `/staff/servicing`. Public preview API `POST /api/servicing-preview` does not persist.

## V0.11 — next build
- Persist a loan application as a snapshot of product version, quote, schedule and servicing policy.
- Bind submit, branch recommendation and head-office decision to that snapshot and to distinct staff subjects.
- Still no disbursement posting.

## V0.12
- Transactional disbursement and receipt journals behind `FINANCIAL_POSTING_ENABLED`, default false.
- Idempotency keys, optimistic versions, and reversal journals. No silent deletes.

## V0.13
- Customer portal reads only that customer's persisted loans, schedules and receipts.
- Statements generated from those rows. Empty state when there is no loan. No sample balances.

## V0.14
- Real-data report registers replace fixture exports for authorised staff.
- Export approval, audit and expiry.

## Blocked on Blue Spark, not on code
- Identity issuer, client IDs, session key.
- Arkesel account and sender ID.
- Signed lending policy: interest method, fees, penalty, allocation order, early-settlement rebate.
- Regulatory confirmation before the first real borrower.
