# Backups, error alerts and rollback

Status: written 2026-12-16 for Geofry's review. Facts about the live system were read on 2026-12-16 from Render and from this repository. The live services are the Render "staging" services (`oadl-api-staging`, `oadl-storefront-staging`, `oadl-portal-staging`, database `oadl-db-staging`); there is no separate staging.

## 1. Backups today

- `oadl-db-staging` (Frankfurt, PostgreSQL 18) is on the paid `0.1c-256mb` plan, so Render keeps continuous point-in-time recovery (PITR): the past 3 days on a Hobby workspace, the past 7 days on Pro or higher. Which workspace plan OADL is on is UNVERIFIED here; read it in the Render Dashboard.
- A PITR recovery never overwrites the original. It creates a NEW database as it was at a chosen time, which cannot be within ten minutes of now. The new database copies the original's inbound IP rules (currently none, so nothing outside Render can reach it).
- Logical backups (exports) exist only when someone presses **Create export** on the database's Recovery page. Render keeps each one for seven days. Nothing creates them on a schedule.
- **No restore has been tested yet** (TEAM_TASKS G2). The local export restore is described in [`BACKUP_RESTORE_RUNBOOK.md`](BACKUP_RESTORE_RUNBOOK.md) Part B.

Source: [Render Postgres backups](https://render.com/docs/postgresql-backups) (read 2026-12-16).

## 2. PITR restore test (never touches the live database)

1. Render Dashboard, `oadl-db-staging`, **Recovery**, **Perform a recovery**. Pick a time about an hour ago. Name the new database `oadl-db-restore-test` and keep **Copy Existing Settings** on Yes.
2. Wait until it shows **Available**. Change no service: every `DATABASE_URL` stays on the live database.
3. Check it: add one inbound rule for your own current IP on the **copy only**, run `compare.sql` from the runbook (A6, counts only) against the copy, and compare with the portal. Expected: the same tables; `_prisma_migrations` row count equals the number of folders in `apps/api/prisma/migrations` at the deployed commit; the order count matches the chosen time.
4. Delete the copy the same day. While it exists it is billed like any new database on its plan (`0.1c-256mb` is $6 a month, see `DEPLOYMENT.md`).
5. Record the date, result and row counts in `DEPLOYMENT.md`, go-live item 2, and mark G2's restore part done.

## 3. Error alerts (PROPOSED, not set up)

Checked 2026-12-16: over the previous 7 days the API had no crash, failed-deploy or failed pre-deploy (migration) events, and no `ERROR` or `Exception` lines in its logs.

1. **Render notifications** (free): Workspace Settings, Notifications, **Default Service Notifications** set to **Only failure notifications**, destination email. Covers a failed build or deploy (including a failed migration in the pre-deploy step) and a running service becoming unhealthy (`/health` answers 503 when the database is down). Applies to the API, the shop and the portal. Source: [Render notifications](https://render.com/docs/notifications) (read 2026-12-16).
2. **Outside uptime check** (free tier of an uptime service; a new account): every 5 minutes on the API's `/health`, the shop and the portal; email after 2 failures in a row. It catches outages Render would not report itself (DNS, Cloudflare, the domain).
3. **Error tracking inside the API** (for example Sentry's free plan; a new account): a separate code PR that sends only unexpected 500 errors, with personal data off (no phone numbers, names, addresses or cookies), and a `SENTRY_DSN` variable on `oadl-api-staging`. Alert on a new kind of error or more than 10 errors in an hour.
4. Keep the daily look at the portal **Sync** screen for failed SMS and Sheet jobs ("Operations" in `DEPLOYMENT.md`).

Alerts go to Geofry's email first; the client's manager can be added later.

## 4. Rollback plan

### A. A bad deploy (code only)

1. Render Dashboard, the broken service, **Events** (or Deploys), the last good deploy, **Rollback**. Render reuses that deploy's build, so there is no rebuild. Each service (API, shop, portal) is rolled back on its own.
2. A rollback from the Dashboard **turns auto-deploy off** for that service. Revert the bad PR on GitHub, let CI pass, merge, then turn auto-deploy back on in the service's Settings, so `main` and the live code match again.
3. Check `/health`, place and cancel one test order, and sign in to the portal.

UNVERIFIED: whether Render runs the pre-deploy step (`prisma migrate deploy`) again on a rollback. Either way the database keeps any migration the bad deploy applied, so the older code must work with the newer schema (section B).

Source: [Render rollbacks](https://render.com/docs/rollbacks) (read 2026-12-16).

### B. A bad database migration

Prisma has no automatic "down" migration.

- **The migration fails during pre-deploy:** the deploy stops and the old code keeps running. Add a temporary inbound rule for your IP, undo any half-applied change, run `pnpm exec prisma migrate resolve --rolled-back <migration_name>` from `apps/api`, remove the rule, fix the migration in a PR and deploy again.
- **The migration ran but was wrong, no data lost:** write a new migration that undoes it (`prisma migrate diff` helps) and ship it like any other change. Older code keeps working if the migration only added tables or columns.
- **The migration lost or damaged data:** PITR to a time just before the deploy (a new database, section 2 steps 1 to 3), check it, point `oadl-api-staging`'s `DATABASE_URL` at the new database's **internal** URL and redeploy. Orders placed after that time are not in the copy: copy them across from the old database before deleting it.

### C. Prevention

- Before any migration that drops or renames a column or table, press **Create export** first (release checklist: "a backup taken before applying to production").
- Split such a change in two deploys: add the new column and copy the data; remove the old one in a later deploy.
