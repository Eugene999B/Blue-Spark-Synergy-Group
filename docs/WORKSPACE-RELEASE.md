# Workspace release and go-live controls

The staff workspace now shares one mobile/desktop navigation shell. Settings contains the company profile, institution-wide business policy, branches, products and security. Built-in roles remain protected; custom roles use labelled permission groups and cannot grant administrator appointment or combine origination with approval.

## Operational reporting
Application-stage totals and charts are calculated from persisted, permission-scoped records. The trend uses creation dates recorded on new files; older files without dates are not assigned an invented date. These amounts are not a loan book, cash, revenue or a trial balance. Accounting contains a persistent, institution-administered chart of accounts and a branch-scoped preparation register for balanced debit/credit journals. A distinct finance reviewer can accept or return a journal; accepted drafts remain unposted, with no financial balances affected. No default account codes or company policy figures are seeded.

## Documents and exports
The protected control API generates CSV reports and branded acknowledgement/schedule PDFs. It uses staff sessions, the existing origin guard and branch/role checks, masks SMS recipients, omits password hashes and neutralizes formula-like CSV cells. Export events are audited. Recent audit exports cover the latest 500 events in the control document, not the entire append-only PostgreSQL audit table. A schedule is not a receipt, and an approved but unreleased loan must never produce a payment receipt. No public export route is enabled.

## SMS
Arkesel credentials remain in Railway. The SMS centre distinguishes credential configuration from an administrator's confirmation of sender approval. Sending remains stopped until the administrator confirms actual approval with their password. Confirmation is a manual control, not a provider certification. History includes invitation/recovery request and link lifecycle, not handset delivery; delivery callbacks and general customer messaging remain unimplemented. Four-hour staff invitation expiry and the existing one-time recovery restrictions are preserved.

## Remaining go-live work
- Configure and exercise the existing customer identity integration using verified enrollment; customer access cannot be activated merely by changing UI.
- Complete actual identity/document verification, independent lending UAT, and secure customer data handling before enabling production onboarding.
- Implement journal posting with balanced entries, unique transaction references, reconciliation, operational cash controls, reversal approvals, loan servicing and actual receipt issuance; obtain business approval and verification before enabling financial posting.
- Verify sender approval in Arkesel, delivery callback authenticity and delivery status reconciliation before general SMS.
- Run mobile and desktop authenticated UAT, including all branch roles and full accounting workflows. No live data or demo entries should be inserted for testing.

Do not enable real-data, identity or monetary posting environment flags as part of this interface release. Do not expose the private database.
