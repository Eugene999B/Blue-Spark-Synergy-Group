# Completed features

Checked items exist as code and automated tests or CI schema checks. They are not a licence to take live deposits or make live loans.

## Portals
- [x] Company site, staff portal and customer portal on separate Railway origins
- [x] Phone number normalisation to `+233`
- [x] Staff and customer sign-in, activation and recovery entry points
- [x] Host-only session cookie design and fail-closed identity configuration
- [x] Legacy public demo routes redirected away from fictional workspaces

## Identity and data controls
- [x] Staging schema for staff, customers, guarantors, phone linkage, OTP and SMS reservation
- [x] Branch isolation checks in CI Postgres
- [x] Registration validation and encrypted-at-rest column design
- [x] Arkesel request authentication, rate limit and replay checks, with send disabled

## Lending math
- [x] Flat and reducing-balance quotes in integer pesewas
- [x] Weekly (four per contractual month) and monthly dated schedules
- [x] Penalty assessment from a supplied annual rate and grace period
- [x] Loan lifecycle: draft, submit, branch, head office, disburse, collect, cheque, reversal, collateral refund, close
- [x] V0.10 allocation waterfall: penalty, then interest, then principal, oldest instalment first
- [x] Partial receipts and exact payoff
- [x] Overpayment rejected by default, or held in suspense when the policy says so
- [x] Early settlement: full contract, unearned-interest rebate, or reducing accrual
- [x] Refinance and top-up cash identity
- [x] Portfolio-at-risk on full outstanding principal
- [x] Balanced draft journals for collection, settlement, disbursement and two-person write-off

## Reporting shell
- [x] Nineteen fixture registers and five packs in Excel, Word, PDF, CSV and ZIP
- [x] Export endpoint refuses to run as real customer data

## Institution settings (V0.11)
- [x] First administrator, with no built-in password
- [x] Additional administrators, branch managers, credit officers, accountants, cashiers, collections, auditors, customer support, and custom roles
- [x] Permission checks on the server, including a bar on appointing administrators from a custom role
- [x] Loan product drafts: interest, processing fee (fixed plus percent, optional cap), collateral, risk premium, late charge, grace days, affordability, guarantors, approval limit
- [x] A second officer must approve a product
- [x] Lockout, session length and password rules
- [ ] Live posting and SMS still off

- [ ] Company identity provider connected
- [ ] Production database used for operational records
- [ ] Persistent loan accounts
- [ ] Live ledger posting
- [ ] Live payments or mobile money
- [ ] Live SMS
- [ ] Reports from real rows
- [ ] Independent security review and UAT
