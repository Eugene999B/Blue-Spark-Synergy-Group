# Shareholder workspace and verified invitations

## Access
The private staff sign-in also serves shareholders. Only a Super Administrator can record or change holdings or prepare and review distribution records.
- Settings → staff accounts: invite with the chosen role, Ghana mobile number, optional reference name, ownership percentage and register reference (required for a shareholder-only invite). An existing staff member can become a shareholder without changing their staff permissions.
- Settings → Shares → Share register: assign or update an existing account. Record only approved ownership and capital supported by the company's formal register. Percentages are held in basis points, with a combined active and reserved limit of 100%.
- Shareholders without staff duties see their private profile, ownership history, company financial aggregates and confirmed personal distributions. They cannot access customer records, administrative data, loan servicing or other owners' holdings.

## Activation
The invitation is valid for four hours. The recipient enters their mobile number, name, date of birth, optional email and matching password, then requests an SMS code. The six-digit code expires after five minutes (or the invitation expiry, if earlier), has limited attempts, and is bound to the invitation and submitted profile. The account and reserved ownership are created atomically only after successful verification. An optional email is not verified and is not a recovery identity.

## Distributions and statements
The financial view reads aggregate recorded posted business transactions, excluding synthetic testing records. The proportional book interest and surplus are indicative, not an appraisal, guarantee, or approved dividend. Only a fully allocated 100% register can have a distribution prepared. A second Super Administrator must independently confirm the frozen allocation. Integer allocation distributes rounding remainders so the total equals the declared amount. External payments can be recorded against confirmed allocations with unique references; no payments are initiated and no accounting journal is automatically created. Formal corporate ownership, dividend declarations and accounting posting remain separate responsibilities.

## SMS
Shareholder relations has distinct ownership-change, distribution-confirmation, recorded-payment and monthly-performance rules. Each defaults off, uses configured recipients and eligibility checks, and is checked by the existing 30-minute SMS worker. No additional Railway service is needed. The live Arkesel sender must already be configured and approved to invite and verify accounts. Test coverage exercises local OTP and activation without sending actual SMS or issuing real shares.
