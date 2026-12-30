# Railway tasks for ChatGPT

Do this in the Railway dashboard only. Do not change application code, do not commit secrets, and do not paste secrets back into chat.

Repository: `Eugene999B/Blue-Spark-Synergy-Group`
Branch to deploy: `feature/enterprise-foundation`
Latest commit to wait for: the newest commit on that branch after `243be85`.

## 1. Point every service at that branch

These services must deploy from `feature/enterprise-foundation`, not `main`:

- `blue-spark-web`
- `blue-spark-staff`
- `blue-spark-customer`
- `blue-spark-api`

Leave `RAILWAY_SERVICE_NAME` as Railway sets it. The site uses that name to keep the three websites apart.

## 2. Staff service variables only

On `blue-spark-staff`, set:

- `BLUE_SPARK_CONTROL_KEY` = a new secret from `openssl rand -base64 32`. It must decode to exactly 32 bytes. Generate it inside Railway. Do not reuse an old key and do not put it in GitHub.
- `BLUE_SPARK_DATABASE_URL` = the private Postgres URL already attached to this Railway project. Use the private URL, not a public proxy. This is what keeps settings, staff, customers and applications after a restart.

Do not set any of these:

- `BLUE_SPARK_FIXTURE_TESTS`
- `FINANCIAL_POSTING_ENABLED`
- `REAL_CUSTOMER_DATA_ENABLED`
- `BLUE_SPARK_IDENTITY_ENABLED`
- Arkesel or SMS keys
- a default administrator password

## 3. Do not touch

- Do not delete the Postgres service.
- Do not run a seed or a demo import.
- Do not open the database to the public internet.
- Do not put the database URL or the control key in a GitHub variable, a pull request, or a chat reply.

## 4. Check after the new deploy finishes

- `https://blue-spark-web-production.up.railway.app/` shows the portal choice.
- `https://blue-spark-staff-production.up.railway.app/settings` opens institution settings. It must not bounce to a broken identity login.
- `https://blue-spark-staff-production.up.railway.app/operations` opens the register.
- `https://blue-spark-staff-production.up.railway.app/api/exports` returns 404.
- Create the first Super Administrator once, on that settings page. Write the temporary password down outside Railway and outside GitHub. There is no second chance to create that first account.

## 5. Reply with only this

Reply with the deploy commit, whether the four checks loaded, and whether the two staff variables exist. Reply "set" or "missing". Never reply with the values.

## Temporary homepage maintenance (30 December 2026)
The company root URL (including the original Railway company URL) returns HTTP 503 with a short maintenance notice and no caching. All staff/customer routes and public support remain operational. The homepage design is preserved in source; local fixture previews are unaffected.
To reopen the public homepage, set the non-secret environment variable `BLUE_SPARK_HOMEPAGE_MAINTENANCE=false` on **blue-spark-web** and deploy, then verify the company root returns HTTP 200. Setting it to `true` (or removing the override during this maintenance period) restores the temporary gate.
