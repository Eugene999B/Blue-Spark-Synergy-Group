# Blue Spark Export & Intelligence Center

## Implementation status (27 December 2026)

The current export center is an actual downloadable **development demo**, not merely visual buttons. It uses 100% synthetic, deterministic fixtures with fictional identities and no records from PostgreSQL.

- Public demonstration UI: `/exports`
- Read-only catalog / live filtered preview: `GET /api/exports`
- File-generation endpoint: `POST /api/exports`
- Source catalog: `apps/web/lib/exports/catalog.ts`
- Format renderers: `apps/web/lib/exports/render.ts`
- Browser UI: `apps/web/app/exports/studio.tsx`
- Automated smoke test: `apps/web/tests/exports-smoke.mjs`

**The word "production" in the Railway environment name describes the hosting environment only. This preview is not an authorized operational lending or audit product.**

## Report families

| Family | Registers |
|---|---|
| Portfolio | Portfolio, applications, schedules, branch performance |
| Customers | Customers, guarantors |
| Treasury | Disbursements, repayments, collateral, cashbook, reconciliation |
| Risk & compliance | Approvals, arrears, document index, audit trail, exceptions, integrity controls |
| Operations | Loan products, SMS event register |

All 19 registers use an internal typed column definition, branch field, business date and report identity. Summary metrics are derived from the same synthetic base records (not placeholder graphics).

## Business intelligence packs

1. Complete Business Archive: all 19 registers.
2. Executive Board Pack: portfolio, branches, collections, arrears, approvals, exceptions, integrity.
3. Credit & Portfolio Pack: loan lifecycle including guarantors, schedules and collateral.
4. Treasury & Reconciliation Pack: money movement and balancing evidence.
5. Compliance Evidence Pack: approval and audit history, arrears, documents, SMS and controls.

Each pack honors branch and business-date scope. Snapshots have their own date and therefore may be absent when the window excludes that snapshot.

## File output behavior

- **XLSX:** multi-sheet Office Open XML workbook with a cover, one worksheet per selected register, data dictionary, frozen headers, autofilter, money/number types, striping and print defaults.
- **PDF:** landscape, multi-page, branded leadership dossier with a summary and each register, chunking wide table columns so no field is entirely omitted.
- **DOCX:** editable, landscape Word document with report index, management metadata, organized section tables, footer and visible DEMO classification.
- **CSV:** UTF-8 with BOM and RFC 4180 quoting. Untrusted text beginning with spreadsheet formula characters is neutralized while verified numeric values retain their sign and numeric representation.
- **ZIP master archive:** Excel, PDF, Word, individual CSV registers, a README and `manifest.json` containing file sizes and SHA-256 digests. Digests indicate file integrity within this package; they are not a cryptographic signature or official attestation. The multi-register CSV choice returns CSV register ZIP.

No external secrets are needed because no third-party platforms or customer databases are accessed.

## Security boundary today

- Export generation is enabled only when `BLUE_SPARK_MODE=development` and both `REAL_CUSTOMER_DATA_ENABLED=false` and `FINANCIAL_POSTING_ENABLED=false`.
- All output is synthetic; the application refuses report keys, branches, invalid dates and file formats outside the fixed allowlist.
- Requests are bounded; output is marked synthetic; responses use no-store and nosniff headers.
- Real customer KYC documents, phone numbers, live transactions and other businesses' data are not included.
- Do not rewire this endpoint to database records without implementing all production controls below.

## Gates for real records

1. Staff SSO/MFA, sessions, RBAC/ABAC and organization/branch-level enforcement on the server before every query.
2. Data classification and least-privilege report catalogs by department; Head Office cross-branch exports require appropriate authority.
3. Step-up MFA and two-person approval for sensitive whole-business, KYC, customer contact, guarantor and audit-history exports.
4. Audited export jobs: authenticated requester, business purpose, branch/date filter, approved export scope, approval chain, snapshot time, artifact hash, download time, expiry and revocation.
5. Consistent database snapshots, reviewed loan state, comprehensive ledger reconciliations, settlement status and exception annotation.
6. Large datasets use paginated or streaming queries and a background worker with bounded rows, size and memory; store encrypted artifacts in private Cloudflare R2 or equivalent, using short-lived download URLs.
7. Records with personal information are protected by encryption, retention controls, data minimization, watermarking and an organization-specific export policy; expiry and access revocation are enforced.
8. Versioned templates, GDPR/Ghana Data Protection Act compliance review, audit-retention policy, document provenance, no uncontrolled sharing and tested export restoration.
9. Security testing for formula/CSV injection, malicious content and XML encoding, broken access control, concurrency, duplicate jobs, data leakage, ZIP integrity and back-pressure.
10. Financial results must reconcile to immutable ledger snapshots. An export is not the system's backup or system of record.

## Release checks

The GitHub Actions web job runs a Next.js typecheck, production build, and document-export smoke test using a local development-mode server. Tests download and inspect XLSX, PDF, DOCX, CSV, CSV bundles and ZIP master archives. They check Office ZIP CRC, SHA-256 digests, catalogs and unauthorized report/branch rejection. A separate Railway browser verifier checks the visible interface.
