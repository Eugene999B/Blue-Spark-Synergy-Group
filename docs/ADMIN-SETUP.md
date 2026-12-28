# First administrator — restricted institution setup

On the **staff service only**, set BLUE_SPARK_DATABASE_URL to the private existing Postgres reference and BLUE_SPARK_CONTROL_KEY to a stable 32-byte base64 key. Never commit either value. BLUE_SPARK_SETUP_PHONE restricts the initial account to the owner-confirmed phone. BLUE_SPARK_SETUP_TOKEN is a dedicated random 32-byte hexadecimal secret; retrieve privately in Railway and enter it at /settings. Choose your own strong password directly in the browser. The endpoint refuses missing/wrong tokens and other phone numbers, and refuses all further setup once any staff account exists. Remove the two setup variables after activation; do not rotate the persistent control key casually.

The institution control data is serialized in a PostgreSQL transaction, with an advisory lock and no production file fallback. Anonymous users receive no institution records. Staff reads are branch-filtered and password changes and sign-out revoke prior sessions.

This is a restricted institution configuration release, not financial go-live. No actual customer onboarding, approval, financial posting or SMS until verified identity/MFA, KYC, ledger, policies, permissions, external providers, backups and UAT are complete. No built-in admin password. Do not use production credentials in test environments.
