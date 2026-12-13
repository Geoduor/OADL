# Deployment

Short version for readers and markers. The full, dated record (every environment variable, the release checklist, problems we hit on Render and how we solved them) is in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Where it runs

| Part                      | Service                                         | Address                                                                                               |
| ------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Storefront (Next.js)      | Render web service `oadl-storefront-staging`    | https://oadl.co.ke                                                                                    |
| Portal (Vite static site) | Render static site `oadl-portal-staging`        | https://app.oadl.co.ke                                                                                |
| API (NestJS)              | Render web service `oadl-api-staging`           | https://oadl-api-staging.onrender.com (the portal calls it through a same-origin rewrite at `/api/*`) |
| Database                  | Render Postgres 18 `oadl-db-staging`, Frankfurt | private network only; all internet traffic is blocked                                                 |
| DNS and bot check         | Cloudflare (DNS only records, Turnstile)        |                                                                                                       |

All services are paid Render instances in Frankfurt (Render has no African region). Render builds from `main`.

## How a change reaches production

1. Open a pull request. CI must pass lint, typecheck, unit tests and the API end-to-end tests. `main` is protected by a ruleset.
2. Merge the pull request on GitHub.
3. Render deploys the API first. Its pre-deploy command `pnpm --filter api exec prisma migrate deploy` applies any new migration. Failed deploys leave the previous version running.
4. Check `https://oadl-api-staging.onrender.com/health` returns `{"status":"ok"}`.
5. Storefront and portal deploy from the same commit. `NEXT_PUBLIC_*` and `VITE_*` values are fixed at build time, so changing one needs a manual redeploy.
6. Try it with one fake order and cancel it.

## Configuration

Every setting the three apps read is listed, with a placeholder value and a note on what it does, in [`.env.example`](.env.example) at the root of the repository. Each value is marked REQUIRED or OPTIONAL, and grouped by the file that app reads.

To configure a new copy of the project:

1. Copy the API block of `.env.example` into `apps/api/.env`, the portal block into `apps/portal/.env` and the storefront block into `apps/storefront/.env.local`.
2. Replace every `CHANGE_ME` placeholder with your own value. Leave an OPTIONAL value empty to keep that feature off.
3. In production, set the same names in each Render service's Environment tab instead. Real values live only there and are never committed.

The table in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md#environment-variables-names-only-never-commit-values) says which service uses each variable and why.

## Build and start commands

| Service    | Build                                                                                   | Start                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| API        | `NODE_ENV=development pnpm install --frozen-lockfile && pnpm --filter api build`        | `pnpm --filter api start:prod` (pre-deploy: `pnpm --filter api exec prisma migrate deploy`; health check `/health`) |
| Storefront | `NODE_ENV=development pnpm install --frozen-lockfile && pnpm --filter storefront build` | `pnpm --filter storefront start:prod`                                                                               |
| Portal     | `pnpm install --frozen-lockfile && pnpm --filter portal build`                          | publish directory `apps/portal/dist`                                                                                |

## Security notes

- The database accepts no internet connections; seeding from a developer machine needs a temporary inbound rule that is removed afterwards.
- Storefront sends `X-Frame-Options`, `X-Content-Type-Options`, `Permissions-Policy` and a `Content-Security-Policy-Report-Only` header; the portal's headers are set in the Render Dashboard.
- Known open items before the real launch (see `docs/DEPLOYMENT.md`, "Before go-live"): the `TRUST_PROXY` value for Render is unverified, real Turnstile keys, a tested backup restore, and the Google Sheet and SMS setup.
