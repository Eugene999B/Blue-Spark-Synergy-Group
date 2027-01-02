# Blue Spark Synergy Group

Enterprise microfinance platform: Next.js/TypeScript portals, Kotlin/Spring Boot finance API and private PostgreSQL.

## Portals
- Company: https://blue-spark-web-production.up.railway.app/
- Staff: https://blue-spark-staff-production.up.railway.app/settings
- Customer: https://blue-spark-customer-production.up.railway.app/
- API health: https://blue-spark-api-production.up.railway.app/api/health

## Current release scope
V0.12.2 prepares a restricted institution configuration and first-admin activation release. Staff roles, approved-product configuration, branches and organization settings are backed by private PostgreSQL. There are no public sample portfolios or export downloads. The existing finance domain and staging migrations are retained; they are not a live ledger.

**Real financial operations are not authorized:** customer onboarding, approvals, posting, disbursement, payments, customer account access and SMS require the remaining identity, KYC, security, transactional ledger, company policy and provider readiness controls. Never use real borrower information before readiness sign-off.

See [administrator setup](docs/ADMIN-SETUP.md), [production readiness](docs/PRODUCTION-READINESS.md), [roadmap](docs/ROADMAP.md), and [Arkesel integration](docs/ARKESEL-IDENTITY-SMS.md).

## Verify
From apps/web: npm install, npm run typecheck, npm run test:control, npm run build. From services/api: gradle test. GitHub Actions also checks staged database migrations using an isolated CI database. Railway follows feature/enterprise-foundation; configuration and secrets belong in Railway, not source.
