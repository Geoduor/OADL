# Backup and restore rehearsal runbook

Status: for review by Geofry. Written 2026-12-06 for tasks B3 (rehearsal on fake data) and G2 (the real restore test).

## What is confirmed, what is not

Confirmed from Render's documentation (https://render.com/docs/postgresql-backups, read 2026-12-03):
- Paid Render Postgres databases are backed up continuously for point-in-time recovery (PITR). The recovery window is 3 days on a Hobby workspace and 7 days on Pro or higher. PITR restores into a NEW database instance; it does not overwrite the original. You cannot restore to a time within ten minutes of now.
- Databases on the Free compute plan have no recovery and no logical backups.
- Logical backups are created on demand from the database's Recovery page with **Create export**. Each export is a compressed archive named like `2025-02-03T19_21Z.dir.tar.gz` and is kept for seven days.
- Render's restore commands use `pg_restore` in directory format. Render says to install the PostgreSQL client tools for the major PostgreSQL version you are restoring into, and to restore exports **only into an empty database**. Its own command adds `--clean --if-exists`, which drop objects before recreating them.
- Render recommends PITR over a logical export for recovering from data loss, because PITR usually recovers more recent data.

pg_restore options used below (`--list`, `--format`, `--jobs`, `--no-owner`, `--no-privileges`, `--exit-on-error`, `--clean`, `--if-exists`) are described in https://www.postgresql.org/docs/18/app-pgrestore.html. The pg_dump chapter that Render links (https://www.postgresql.org/docs/current/backup-dump.html) was not read when this was written: read it before the PR is merged.

UNCONFIRMED / UNVERIFIED:
- **The exact PostgreSQL version on Render.** The repo says local development is on 18.4 and Render supports 18 (`docs/DEPLOYMENT.md` item 12, D18). Read the exact version on the database's page in the Render dashboard and write it here: `____`. Install client tools of that major version for Part B.
- **The rehearsal was run on PostgreSQL 16.15** (client and server) with the real OADL schema (all migrations applied, the PROSTGUARD seed, a handful of fake orders), because 18 was not available where it was run. The commands do not depend on 16, but re-run Part A once on your own PostgreSQL 18 before relying on it and say so in the PR.
- ~~Whether OADL's Render database is on a paid plan (PITR) or a plan with exports.~~ Confirmed 2026-12-16: `oadl-db-staging` is on the paid `0.1c-256mb` plan (PITR plus on-demand exports). See [`ROLLBACK_AND_ALERTS.md`](ROLLBACK_AND_ALERTS.md).
- Step A3 (placing fake orders through `POST /orders` with `curl`) was not rehearsed end to end. The rehearsal used rows that already existed. `POST /orders` itself is covered by `apps/api/test/orders.e2e-spec.ts`.
- Check A6.3 (`_prisma_migrations` against the migration folders) was not exercised: the rehearsal database was built from the migration SQL files directly, so it had no `_prisma_migrations` table. It applies to a database built with `prisma migrate dev` or `migrate deploy`.

## Rules for this runbook

- Part A uses a local database and fake data only. Nobody needs production access for it.
- Part B uses real customer data (names, phones, addresses). Only Geofry runs it, on his own computer, on an encrypted disk, and deletes everything afterwards (see B6).
- Never paste connection URLs, passwords, restore logs, or screenshots of rows into chat, issues or PRs. Restore error messages can contain row values (for example a phone number in a duplicate-key message).
- Never restore into the Render production database. Part B restores into a NEW, EMPTY LOCAL database.
- Never use `--clean` against anything that holds data you want to keep.

## Part A: rehearsal on fake data (Mark)

You need PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) of the major version found above, and a local PostgreSQL server. Connection strings below use placeholders; use your own local user and password.

### A1. Two empty local databases

```bash
psql -h localhost -U <LOCAL_USER> -d postgres \
  -c 'CREATE DATABASE oadl_rehearsal_src' \
  -c 'CREATE DATABASE oadl_rehearsal_restore'
```

### A2. Build the schema in the source database

Follow "Local database" in `README.md`, but point `DATABASE_URL` in `apps/api/.env` at `oadl_rehearsal_src` (a local database only; check the URL by eye, because only the database tests have a guard against remote databases). Never commit `.env`. From `apps/api`:

```bash
pnpm exec prisma migrate dev     # local only (AGENTS.md section 4)
pnpm exec prisma db seed         # seeds PROSTGUARD only; safe to repeat
```

### A3. Add fake rows

Run the API locally against `oadl_rehearsal_src` with `CAPTCHA_SECRET` set to Cloudflare's public test secret from the README. The public order endpoint allows 10 requests a minute from one address, so either pace the requests, or use the `RATE_LIMIT_DISABLED=true` switch that `app.module.ts` provides for the e2e tests (local use only; never set it anywhere else). Then place about 20 fake orders through `POST /orders` using the body shape in `apps/api/test/orders.e2e-spec.ts` (fake name `Test Customer`, phone `0700 000 000`, a real `countyId` and `productId` from your local database, an offered bundle quantity, a new UUID as `idempotencyKey`). Use fake data only (CONTRIBUTING.md rule 3). Advance a few orders to other statuses with the manager and agent endpoints if you want more variety.

### A4. Take the dump (custom format)

```bash
mkdir -p ~/oadl-rehearsal
pg_dump --dbname="postgresql://<LOCAL_USER>:<PASSWORD>@localhost:5432/oadl_rehearsal_src" \
  --no-owner --format=custom -f ~/oadl-rehearsal/oadl.dump
pg_restore --list ~/oadl-rehearsal/oadl.dump | head -20
```

Do not add `-n public` for this rehearsal: a dump limited to the `public` schema restores with one error, `schema "public" already exists`, and exits with status 1 (observed on PostgreSQL 16.15). A whole-database dump restores with exit status 0.

To rehearse Render's own format as well (directory format, as in Render's "Parallelizing pg_dump" example):

```bash
pg_dump --dbname="postgresql://<LOCAL_USER>:<PASSWORD>@localhost:5432/oadl_rehearsal_src" \
  --no-owner --format=directory --jobs=4 --compress=0 -f ~/oadl-rehearsal/oadl.dir
```

### A5. Restore into the empty second database

```bash
pg_restore --dbname="postgresql://<LOCAL_USER>:<PASSWORD>@localhost:5432/oadl_rehearsal_restore" \
  --exit-on-error --no-owner --no-privileges ~/oadl-rehearsal/oadl.dump
echo "exit status: $?"
```

For the directory dump use `--format=directory --jobs=4` and the directory path instead of the file.

### A6. How to know it worked

1. `pg_restore` exit status is 0 (with `--exit-on-error`, a failure stops the run).
2. Row counts and a checksum per table are identical in both databases. Save this query as `compare.sql`:

```sql
SELECT table_name,
  (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', table_schema, table_name), false, true, '')))[1]::text AS row_count,
  (xpath('/row/h/text()', query_to_xml(format('select md5(coalesce(string_agg(t::text, %L order by t::text), %L)) as h from %I.%I t', ',', '', table_schema, table_name), false, true, '')))[1]::text AS checksum
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
```

```bash
psql "postgresql://<LOCAL_USER>:<PASSWORD>@localhost:5432/oadl_rehearsal_src"     -At -F ' | ' -f compare.sql > src.txt
psql "postgresql://<LOCAL_USER>:<PASSWORD>@localhost:5432/oadl_rehearsal_restore" -At -F ' | ' -f compare.sql > restore.txt
diff src.txt restore.txt && echo IDENTICAL
```

The output holds only table names, counts and hashes, never row contents. Expected: `IDENTICAL`. In the rehearsal, changing one value or deleting one row in the restored copy made the diff show a different checksum for that table.
3. `_prisma_migrations` has the same row count as the number of folders in `apps/api/prisma/migrations`.
4. Look at two or three sample records by hand (fake data only in Part A).

### A7. What the errors mean (observed on PostgreSQL 16.15)

| Situation | Result |
|---|---|
| Whole-database custom dump into an empty database | Exit 0, data identical |
| `-n public` dump into an empty database | Exit 1, one error `schema "public" already exists`; all tables restored |
| Same dump restored again into the now non-empty database, without `--clean` | Exit 1, many `already exists` errors; row counts unchanged here because primary keys blocked the duplicates, but this is why Render says to restore only into an empty database |
| Restore with `--clean --if-exists` into a non-empty database | Exit 0, objects dropped and recreated. This destroys what was there |

### A8. Clean up

```bash
psql -h localhost -U <LOCAL_USER> -d postgres \
  -c 'DROP DATABASE oadl_rehearsal_src' -c 'DROP DATABASE oadl_rehearsal_restore'
rm -rf ~/oadl-rehearsal
```

## Part B: the real restore test (Geofry, task G2)

Goal: prove that a real export from Render can be restored. This is the test the PITR documentation does not replace.

**Run it on staging first.** Do B1 to B6 once against `oadl-db-staging` (test data only), then on production.

**Database access.** The databases accept no outside connections: the inbound rule list was emptied on 2026-12-05 (`docs/DEPLOYMENT.md`). B1 and B3 need a `psql` connection, so add ONE inbound rule for your own current public IP address (never `0.0.0.0/0`), and delete it as soon as B3 is done. The export itself (B2) is created and downloaded from the dashboard and needs no inbound rule. If you prefer not to open access at all, skip B1 and B3 and use only checks 3 to 5 in B5; the test then proves the export restores, but not that nothing is missing.

**B1. Count the live data (read only).** Using the external connection string from the Render dashboard, run `compare.sql` against the live database and keep only the row counts. Save as `before.txt`. Do not keep the checksums for comparison: live data keeps changing.

**B2. Create the export.** On the database's Recovery page click **Create export**, wait until it is listed, then download the `.dir.tar.gz` file. (Render does not allow a second export while one is running.)

**B3. Count again.** Run `compare.sql` against the live database and save the counts as `after.txt`.

**B4. Restore into a NEW EMPTY LOCAL database.** Install client tools of the Render database's major version, then:

```bash
psql -h localhost -U <LOCAL_USER> -d postgres -c 'CREATE DATABASE oadl_restore_test'
tar -zxvf <EXPORT_FILE>.dir.tar.gz
pg_restore --dbname="postgresql://<LOCAL_USER>:<PASSWORD>@localhost:5432/oadl_restore_test" \
  --verbose --no-owner --no-privileges --format=directory <EXTRACTED_FOLDER>/<DATABASE_NAME> 2> restore.log
echo "exit status: $?"
```

This is Render's own command with two changes: the target is a local empty database, and `--clean --if-exists` is left out because there is nothing to clean. Do not put `restore.log` in chat or in a PR; it can contain row values. If the exit status is not 0, count the lines containing `error`, and look at what kind they are, before asking anyone for help. A single `schema "public" already exists` error is expected for some dump types (see A7), but check that the counts below are right.

**B5. How to know it worked.**
1. Run `compare.sql` against `oadl_restore_test` and save the counts.
2. Each table's restored row count lies between its `before.txt` and `after.txt` count. A table that only grows (orders) must satisfy before <= restored <= after.
3. `_prisma_migrations` row count equals the number of folders in `apps/api/prisma/migrations` at the deployed commit.
4. Look at the newest order in the restored copy: its creation time should be close to the time you pressed **Create export**.
5. Spot-check three records by eye on your own computer; do not screenshot them.

**B6. Delete everything.**

```bash
psql -h localhost -U <LOCAL_USER> -d postgres -c 'DROP DATABASE oadl_restore_test'
```

Then delete the downloaded archive, the extracted folder and `restore.log`, and empty the trash.

Record the result (date, Render PostgreSQL version, pass or fail, row counts only) in `docs/DEPLOYMENT.md`, go-live item 2.

## If real data is lost

Use PITR first (Render's page, "Perform a recovery"): it creates a new instance, you check it, then point the services at it. A logical export is the fallback and the long-term copy. Render's page also offers an S3 backup guide for automating retention (https://render.com/docs/backup-postgresql-to-s3, linked from the page; not read).
