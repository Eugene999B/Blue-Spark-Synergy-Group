# Registration readiness

- Staff originator can register customers and guarantors in their own active branch only.
- Verified JWT subject is bound transaction-locally; database grants are checked on each write.
- Phone numbers use AES-256-GCM and a separate HMAC lookup key. Direct staff queries cannot read ciphertext or digests.
- Customer/guarantor and audit record commit together. Duplicate phone or request conflicts roll back atomically.
- Phone ownership and KYC remain unverified after registration.
- Staging migration and tests only. Do not run on live records yet.
- Production gate: company OIDC + MFA, dedicated non-owner DB role, reviewed SECURITY DEFINER owner, encryption and lookup keys in secrets, key rotation and restore plan, secure frontend session, rate limits, KYC and consent checks.
- Only after approval set blue-spark.operations.enabled and blue-spark.operations.customer-registration-enabled true. Existing demo remains read-only.
