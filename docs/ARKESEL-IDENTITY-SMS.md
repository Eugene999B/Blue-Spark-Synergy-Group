# Arkesel verification delivery

- Blue Spark owns its Arkesel account, API key and approved sender ID; never reuse KOFAD/Chalin credentials.
- Official API: https://arkesel.com/developer-api/sms-api/ — POST /api/v2/sms/send, api-key header, JSON sender/message/recipients.
- Provider integration hook: POST /api/internal/identity/sms; exact raw JSON body fields requestId (UUID), audience (staff/customer), purpose (activation/recovery), phone, code (six digits). Sign timestamp + newline + body with HMAC-SHA256; X-BS-Timestamp UNIX seconds, X-BS-Signature hexadecimal signature. Company identity provider must implement this hook and independently generate, expire and verify OTP and gate password creation/reset.
- Authenticated requests only, idempotency, per-phone 60-second cooldown and five per hour, global 60/hour, only known phone numbers, no OTP/body/phone logged, no routine login SMS. Staged SQL only.
- Enable only after reviewed migration, actual identity provider integration, company-owned Arkesel API key and approved sender, and dedicated 256-bit hook secret in Railway. Keep blue-spark.safety.sms-enabled=false before live verification and budget approval. Do not submit API keys in chat or GitHub.
- 202 indicates accepted by Arkesel, not proven handset delivery. Live delivery, SMS abuse protection at provider, verification/recovery end-to-end and sender approval must be tested before launch.
