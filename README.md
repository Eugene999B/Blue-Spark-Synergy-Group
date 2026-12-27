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

**Important:** The web calculator is a client-side demo, not yet integrated with the Kotlin API; the database is provisioned but not connected to this prototype. Do not enable real data entry until authentication, ledger, audit, backup, approvals and compliance are implemented.
