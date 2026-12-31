# Staff access — V0.12.3

Public first-administrator setup is permanently disabled on Railway; the existing administrator stays in PostgreSQL. The local CI bootstrap is unavailable on deployed Railway services.

Only an authenticated Super Administrator can issue an invitation (including another Super Administrator). Re-enter the current password to send. An invitation does not create an active account. The server reserves it transactionally, hashes a 256-bit random token, and sends an HTTPS link via the official Arkesel SMS API. The recipient must provide the invited phone number and choose a password. Tokens live in URL fragments (not request URLs), are one-use, and expire exactly four hours after issue. Revoked, expired, failed and replayed tokens cannot create users. Invitation and reset records never expose tokens or hashes to the UI. Password recovery uses a separate 15-minute token and revokes previous sessions. Provider acceptance is not a delivery guarantee. Invitations address the optional reference name and tell the recipient to click the official link to activate their Blue Spark account within four hours. The staff invitation form previews the message and estimates SMS segments before sending. Names that require Unicode may consume more segments.

On blue-spark-staff only, configure the company-owned BLUE_SPARK_ARKESEL_API_KEY and BLUE_SPARK_ARKESEL_SENDER_ID. After verified ownership and sender approval, set BLUE_SPARK_STAFF_SMS_ENABLED=true. Missing configuration fails closed. Do not reuse other companies' credentials. Verify an actual authorized delivery before relying on the workflow.

This is staff identity/configuration, not full financial go-live. Customer invitations, real KYC data, funds movement, full staff MFA, ledger and payment integrations remain separate readiness gates. Existing staff remain active. Do not touch the stable control key or private database URL.

References: https://arkesel.com/developer-api/ and https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html .
