# Blue Spark Synergy Group — Enterprise Microcredit Platform

**STATUS: DEVELOPMENT PREVIEW ONLY.** Do not use for real customers, loan approval, cash disbursement, payment collections or SMS yet.

## Repository structure
- `apps/web`: Premium Next.js + TypeScript responsive command center (desktop and mobile).
- `services/api`: Kotlin + Spring Boot financial quotation API, using BigDecimal and integer pesewas.
- `services/api/src/main/resources/db/migration`: non-executed draft financial database schema.
- `.github/workflows/verify.yml`: web typecheck/build and backend tests.
- `docs/FOUNDATION-GATES.md`: pending production safety requirements.

## Development
```bash
cd apps/web
npm install
npm run dev
```
```bash
cd services/api
gradle test
gradle bootRun
```

## Quote API
`GET /api/health` returns development-mode status.
`POST /api/quotes` accepts:
```json
{"principalPesewas":1000000,"annualRatePercent":"24","termMonths":3,"frequency":"WEEKLY","method":"FLAT","processingFeePesewas":20000,"newCollateralPesewas":50000,"oldBalancePesewas":120000,"oldCollateralRefundPesewas":30000}
```
All sample rates are illustrative. This endpoint never creates an approved loan or posts money.

## Railway
Separate services named `blue-spark-web`, `blue-spark-api`, and `Postgres`. Configure web service root to `/apps/web`, API service root to `/services/api`, use their Dockerfiles and connect the feature branch for previews. Hostnames and external API keys are configured in Railway, never source.

**Important:** The /quote page uses a server-side private-network proxy to the Kotlin API. The dashboard modal remains a client-only illustration. The database is provisioned but not connected to operational lending data. Do not enable real data entry until authentication, ledger, audit, backups, approvals and compliance are implemented.

## Development preview URLs

- Dashboard (mobile and desktop): https://blue-spark-web-production.up.railway.app/
- Kotlin quotation studio: https://blue-spark-web-production.up.railway.app/quote
- Export & Intelligence Center: https://blue-spark-web-production.up.railway.app/exports
- API health: https://blue-spark-api-production.up.railway.app/api/health

## Full export capability (synthetic demonstration records only)

The Export Center now offers **19 business report registers**, five management packs, branch/date filtering, an accurate report-contents preview, and downloads in Excel (XLSX), Word (DOCX), PDF, CSV or a consolidated ZIP master archive.

The complete archive includes a styled multi-sheet Excel workbook with an executive summary and data dictionary, a paginated PDF dossier, editable Word dossier, CSV registers, a README and a manifest with individual SHA-256 digests.

Exports are real downloadable files made from fictional deterministic fixtures. They are **not** actual Blue Spark business data, official financial statements, or real database backups. CSV text is guarded against spreadsheet formula injection and numeric financial data retain their numeric values.

### Export source and verification

- Apps/web/lib/exports/catalog.ts: typed 19-register report catalog.
- Apps/web/lib/exports/render.ts: branded document and Office Open XML format rendering.
- Apps/web/app/exports: responsive pack/format selection and download UI.
- Apps/web/app/api/exports: guarded catalog, report preview and download endpoint.
- Apps/web/tests/exports-smoke.mjs: checks all outputs, ZIP CRC, workbook sheet count, integrity manifest checksums and invalid-scope rejections.
- Docs/EXPORT-CENTER-ARCHITECTURE.md: security design and gates for real customer records.

GitHub Actions builds the application and smoke-tests the file formats against a running local Next server. The export service refuses to run unless demonstration flags explicitly disable actual customer data and financial posting.

Real whole-business exports must later enforce staff MFA, per-branch permissions, sensitive-report approvals, a complete export audit trail, private encrypted artifact storage, expiry and download revocation.

## Railway services

The Blue Spark Railway project runs a Next.js web service, Kotlin financial API, and a separate PostgreSQL 18 database. Both app services automatically follow the feature/enterprise-foundation GitHub branch. PostgreSQL backups are scheduled daily and weekly.

External SMS, banking, MoMo, storage and other third-party keys are not reused from other businesses or invented. Real customer data, SMS dispatch, disbursement and payment posting remain disabled until consent, security and financial controls have been implemented and tested.

## V0.10 — Servicing engine

`services/api/src/main/kotlin/com/bluespark/finance/LoanServicing.kt` allocates receipts, prices early settlement, refinance and top-up, measures portfolio-at-risk, and builds balanced draft journals. Policies are arguments. No rate, fee or rebate is treated as a Blue Spark board decision, and no journal is written to PostgreSQL.

- `POST /api/servicing-preview` on the Kotlin API, proxied by `POST /api/servicing`
- Signed-in staff open `/staff/servicing`
- Tests: `LoanServicingEngineTest` and the servicing case in `ApiSecurityTest`

Track what is actually finished in `docs/COMPLETED-FEATURES.md`. Track what must still be true before a live loan in `docs/PRODUCTION-READINESS.md` and `docs/ROADMAP.md`.

## V0.11 — Institution settings

`/settings` is the control plane for the lending procedure. The first Super Administrator is created there. That account can appoint more administrators and the other positions, or add a custom role. Loan products store the interest method, processing fee (a fixed amount plus a percentage, with an optional cap), collateral, risk premium, late charge, grace days, affordability ratio and the branch approval limit. A second officer must approve a product before it is effective. Passwords are hashed. Posting and SMS remain off.

The older sections below describe the V0.4 preview. Where they disagree with V0.11 or with `docs/FOUNDATION-GATES.md`, the gates document wins.

**Interactive desktop/mobile workflow demonstration:** https://blue-spark-web-production.up.railway.app/operations

The demo provides a role-and-branch switcher, fictional application cases, processing timeline, approval snapshots, collections, repayment schedules and an activity trail. **It is deliberately a browser-local simulation, not an authenticated database-backed financial system.** Switching the demo role is never a substitute for real staff login.

New Kotlin domain source:
- services/api/src/main/kotlin/com/bluespark/domain/LoanLifecycle.kt — explicit role and branch checks, draft/submit/manager/Head Office/disbursement transitions, optimistic version checks, collections, pending cheques, independent reversals and settlement requirements.
- services/api/src/main/kotlin/com/bluespark/domain/FinancialControls.kt — annual overdue-only penalty calculations and exact integer-pesewa double-entry validation.
- services/api/src/main/kotlin/com/bluespark/domain/OperationalControls.kt — customer metadata and document checks, consent-based SMS outbox rules, arrears aging, and channel reconciliation.
- services/api/src/main/kotlin/com/bluespark/finance/RepaymentScheduleEngine.kt — anchored dated schedules, original-disbursement-date weekly timing, exact principal/interest/remaining balances and totals.
- services/api/src/main/kotlin/com/bluespark/security/ApiSecurity.kt — stateless deny-all-by-default Spring Security. Public routes are health, illustrative quotes, schedules, penalty preview and servicing preview. Everything else is denied.

The Loan Quotation Studio now supports an illustrative disbursement date and displays the exact contractual due dates, principal portions, interest portions, instalment amounts and running principal balances returned by the Kotlin API. All totals are reconciled in the browser before display.

**Draft operations database design:** database/design/2026-12-secure-operations-blueprint.sql — a non-executed, default-deny PostgreSQL schema for real staff, branch access, customers, guarantors, loans, approvals, receipts, ledger, documents, communications and export jobs. It is NOT an applied migration and should not be enabled without a complete identity/MFA and transactional ledger implementation.

Full activation requirements: docs/OPERATIONS-SECURITY-AND-LENDING-DESIGN.md

### Go-live safeguards still missing

Production staff OIDC/MFA; branch-scoped live customer and guarantor storage; private encrypted KYC documents and antivirus scanning; approved loan products; persisted independent approvals and immutable audit; actual two-person disbursement; real balanced journal postings and receipts; bank/MoMo reconciliation; operational Arkesel SMS; and real reports guarded by export permissions.

**Never input real customer or account data into the development preview.** Current Railway database is provisioned and backed up but not used for operational customer data. All real-data, posting, SMS and disbursement flags remain off.
