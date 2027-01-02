# Blue Spark — pre-launch quality audit
Date: 30 December 2026 (Ghana)

## Scope
Public website, staff and customer portals, institution permissions, loan origination, repayment approval, late-interest allocation, reporting, customer support, theme, mobile layouts and Railway health. No real customer account, transaction, SMS or money transfer was initiated; all mutations for testing were against isolated local fixtures. Production checks were anonymous/read-only. Existing synthetic production records and the loan-recording gate were preserved.

## Corrections
- Fail closed on missing, inactive or inconsistent staff branch assignments; revoke existing sessions when custom role permissions change. Restrict custom-role configuration to Super Administrators and require reassignment/revocation before changing a role's scope. Branch-bound roles cannot gain institution-wide management rights.
- Prevent branch closure while active customers, unresolved lending files, pending money records, journals or support tickets remain.
- Revoke customer sessions and OTP proofs when disabling access or deactivating an account, and revoke all sessions/proofs when disabling customer access.
- Prevent a correction from reopening an inactive borrower or branch, at both preparation and independent confirmation.
- Bound customer and staff bridge request bodies by bytes during streaming, including requests without Content-Length. Validate bridge envelope before reading a body.
- Distinguish unposted journals from unconfirmed loan transactions in financial statements and CSV exports.
- Hide synthetic branches and ledger accounts from real staff invitation/assignment or manual journal selectors. Synthetic reporting records remain visible and explicitly labelled.
- Fail safely rather than silently replacing a damaged local test record. Add no-sniff headers and no-referrer for non-indexable portal routes.
- Run theme and search-policy regression tests in CI in addition to control tests and route security verification.
- Mobile visual review found that the homepage photograph could be blank during responsive image loading. Serve the existing pre-compressed, locally hosted WebP photography directly rather than depending on an additional on-demand optimizer request. Preserve its existing credits and design.
- Dependency audit flagged Next.js’s transitive PostCSS 8.4.31. Pinned patched PostCSS 8.5.35 (same major), synchronized the lockfile, used reproducible npm ci installs, and added a high-severity production dependency audit to CI. The repeat npm audit reported zero known production dependency vulnerabilities.

## Verification
- Production build and TypeScript check passed.
- Control, theme and search-policy regression suites passed.
- Local isolated browser checks: 890 checks across nine staff roles, customer account pages, support form, theme changes and several responsive widths; 17 separate manual origination/repayment checks (test canonical pricing endpoint, not the production Kotlin API).
- HTTP navigation and export smoke tests passed in an isolated instance; 27 anonymous production route checks matched expected status/access controls before release.
- Railway reported all five services online before release with zero active notifications, zero failed/crashed deployments in the preceding eight hours and no matching error-level runtime log or HTTP 5xx events in the preceding hour. Daily and weekly PostgreSQL backups were configured; latest daily backup was present. Restore was not attempted.

## Launch requirements
- Administrator and auditor must approve genuine business rules, pricing, account mapping, agreement terms and KYC process; the system is not a certification of regulatory compliance.
- Synthetic data remains for user testing; coordinate removal before actual business reporting. Ensure the synthetic population startup flag is no longer set before final cleanup.
- Review real authenticated staff/customer journeys, the Arkesel delivery flow (not tested to avoid sending real messages), and the live pricing/evidence/posting path under controlled acceptance. No cash is transferred by the application.
- Staff and customer services have Railway sleeping enabled; cold starts can cause delays. Always-on configuration may increase hosting cost and was not changed.
- Previous GitHub verification workflow passed, including API and database jobs; the local executor does not have Gradle or a PostgreSQL server for a new independent integration run.
