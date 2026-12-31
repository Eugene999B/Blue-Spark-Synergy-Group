# Launch acceptance — 31 December 2026

In the staff portal, open Settings → Launch readiness as an active Super Administrator. The live read-only checks exclude the marked synthetic records and staff from real setup requirements. This is an institution configuration report, not a legal or operational certification.

## Acceptance sequence
1. Inspect the existing synthetic cohort, all role-specific workspaces, the public site and customer portal. Retain the cohort until management explicitly approves its removal; do not use mixed test reports as business accounts.
2. Verify branches, independently assigned credit, branch and head-office reviewers, cashier and finance roles. Approve the actual institutional policy and term-specific product rates with the required independent reviewer.
3. Confirm authorized identity verification and reviewed agreement evidence. A portal account or Ghana Card entry is not biometric verification. Do not relax the evidence gates to complete a test.
4. Verify a private authoritative contract quote, review its net cash/total repayment/schedule, and confirm external payment evidence with a different authorized staff member. Manual general ledger posting and external transaction recording are separate controls; the application does not transfer funds.
5. Check the issued repayment receipt, correction voucher, statement and its QR/fingerprint against the confirmed transaction. Customers may download or generate their own confirmed financial documents, not other borrowers' files or loan agreements. A repeated issuance of an unchanged revision reuses its original PDF.
6. Check BlueSparkSG SMS credentials, sender approval, receipt of one separately authorized test message, and the private scheduler heartbeat. Automated rules default off. Choose recipients and half-hour schedules outside quiet hours. Never send synthetic records alerts.
7. Confirm daily/weekly backups and run a controlled recovery exercise in isolation, without overwriting production. Obtain management and auditor acceptance.

## Railway operating profile
Keep one instance per portal/API and idle sleeping enabled. The private worker runs as a scheduled short-lived process every 30 minutes, not an always-on worker. Automated alerts may wait for the next run (and longer during quiet hours, cold starts or provider interruptions). OTP and invitations are separate immediate requests. General dashboard loads omit the SMS history unless the SMS centre requests it. Backups and the database remain protected; no data is removed for compute savings.

## Isolated acceptance checks
The pre-launch regression uses local fictional fixtures, never production borrowers or real SMS. Check build, TypeScript, control/servicing, theme, search and protected route suites. Review the staff/customer portals at narrow phone and desktop widths, verify the public enquiry reaches staff, and exercise receipt downloads and QR/fingerprint verification against local transaction fixtures. The local end-to-end pricing integration uses a deterministic fixture adapter; the Java API's own contract regression runs independently in CI. Production integration sign-off remains necessary.
