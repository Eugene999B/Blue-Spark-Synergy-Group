# Production readiness

Do not mark an item done because a preview page exists. Mark it only after the control is enforced on the server and has been exercised with non-production data.

## Identity
- [ ] Blue Spark-owned OIDC issuer, client, audience and MFA
- [ ] First administrator provisioned without a shared password
- [ ] Activation SMS delivered through Blue Spark's own Arkesel account
- [ ] Password recovery proven, then the OTP burned
- [ ] Session revocation and lockout proven
- [ ] Staff permissions enforced in the API and the database, not only in the browser

## Books
- [ ] Chart of accounts approved
- [ ] Product, fee, penalty and allocation policy approved and versioned
- [ ] Migration reviewed on a staging database that is not the public preview
- [ ] Disbursement, receipt, settlement and write-off journals commit atomically
- [ ] Duplicate references rejected
- [ ] Reversal is a new journal approved by a second person
- [ ] Trial balance, income statement and balance sheet generated from those journals
- [ ] Backup restored onto a clean database and compared

## Customers
- [ ] Ghana Card and KYC workflow signed off
- [ ] Customer portal shows only that customer's stored loans
- [ ] No invented balances anywhere on a Railway hostname

## Release
- [ ] GitHub web, API and database jobs green on the commit being released
- [ ] Railway web, staff, customer and API deploys healthy
- [ ] `FINANCIAL_POSTING_ENABLED` remains false until the books items above are checked
- [ ] `BLUE_SPARK_IDENTITY_ENABLED` remains false until the identity items above are checked
- [ ] Written acceptance from Blue Spark management

Current release candidate: **not a candidate**. Latest engineering increment is V0.10 servicing math only.
