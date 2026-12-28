# Emergency administrator recovery without SMS

Configure only blue-spark-staff in production, with private Postgres and the existing control key:
- BLUE_SPARK_ADMIN_RECOVERY_TOKEN: new cryptographically random 32-byte hexadecimal token.
- BLUE_SPARK_ADMIN_RECOVERY_PHONE: exact existing active super administrator's registered phone.
- BLUE_SPARK_ADMIN_RECOVERY_EXPIRES_AT: Unix epoch milliseconds, no more than four hours in the future.

Never put values in git or share them in messages. Redeploy the staff service. On /settings choose **Use one-time administrator recovery code**. Enter the registered phone, code, and a new permanent password twice. Password reset and persistent one-time consumption occur in the same database transaction, and all previous sessions and unredeemed SMS recovery links are revoked. It cannot create a new administrator, resurrect a suspended account, accept any arbitrary password or reuse a consumed token. The normal sign-in stays unchanged. Remove the three temporary variables after recovery. No SMS or other provider is enabled.
