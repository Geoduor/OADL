# Deployment

Status: Draft v0.1, 2026-11-15. Platform details below are plans, not verified facts. Check each provider's current documentation and terms.

## Environments

| Environment | API | Storefront | Database |
|---|---|---|---|
| Local | `pnpm dev:api` | `pnpm dev:storefront` (http://localhost:3001) | Local PostgreSQL (Docker) or a separate dev database |
| Staging (recommended) | Render | Render | Separate Render Postgres (a cheaper plan; free Postgres expires after 30 days) |
| Production | Render (paid) | Render (paid web service) | Render Postgres (paid) |

## Go-live plan (researched 2026-11-26; costs need the owner's approval, AGENTS.md §9)

Verified from current official pages (links in "Sources" below):

- **Vercel Hobby is not for commercial use (so Vercel is not used, see decision below).** Terms, section 4: "You shall only use the Services under a Hobby plan for your personal or non-commercial use." OADL sells to customers, so the storefront and portal need **Vercel Pro**. Developer seats are $20 per user per month (Hobby plan page); whether Pro has a further base fee is UNVERIFIED (read the Pro plan page before approving). Free Hobby is fine only for throw-away staging.
- **Render web service:** `0.5c-512mb` is $7 a month (pricing page, 2026-11-26). Render's own Prisma guide says the pre-deploy command runs only on **paid** web services and uses `npx prisma migrate deploy` as the Pre-Deploy Command and the **internal** database URL for `DATABASE_URL`. Adapt to our pnpm commands and test on staging.
- **Render Postgres:** `0.1c-256mb` is $6 a month; the free database has no backups or recovery. Paid databases get point-in-time recovery: 3 days on the Hobby workspace, 7 days on Pro. Logical backups (dashboard download) are kept 7 days on every workspace plan. Backups stay in the database's region. A restore test is still required (item 2).
- **Region:** Render has no African region (Oregon, Ohio, Virginia, Frankfurt, Singapore). Frankfurt is probably closest to Kenya (inference, UNVERIFIED): measure from a Kenyan phone before choosing (Q28). API and database must share a region to use the private network.
- **Cloudflare Turnstile Free:** up to 20 widgets, 10 hostnames per widget, unlimited challenges, 7 days of analytics. One widget with the production hostnames is enough.
- **Domain:** `.ke` names can only be registered through KeNIC-accredited registrars; prices differ per registrar and KeNIC lists none, so compare registrars (price UNVERIFIED). Minimum one year.

Still UNVERIFIED: Vercel Pro base price; `.co.ke` price; Facebook-side steps (Sharing Debugger and in-app browser behaviour, US-9).

Decision (2026-11-26, owner): **everything runs on Render** (API, database, storefront, portal). Vercel Hobby is non-commercial, so Vercel is not used for the live site (a throw-away Hobby project is fine for staging tests with no real customers).

Render layout (verified from Render docs unless marked):

- **API:** Web Service, Node, paid, Pre-Deploy Command runs `prisma migrate deploy` (adapt to pnpm; UNVERIFIED on Render).
- **Storefront (Next.js, server rendered):** Web Service, Node, paid. Render's Next.js page shows Build `yarn; yarn build` and Start `yarn start`; our equivalents are pnpm commands (UNVERIFIED). Node version is set by `NODE_VERSION` or `.node-version`.
- **Portal (Vite SPA):** Static Site, free to deploy, custom domains free (2 on Hobby workspace); outbound bandwidth and build minutes count against the workspace's included amounts (amounts not stated on the page, UNVERIFIED). Add one **Rewrite** rule in the dashboard: Source `/*`, Destination `/index.html`, Action Rewrite (so refreshing `/orders/...` works). Render's page does not say whether this can live in `render.yaml`.
- **Monorepo:** commands run relative to the service's Root Directory. Native Node services can read files outside it (so the pnpm workspace root is reachable), but changes outside it do not trigger a deploy unless added to **Build Filters** (paths relative to the repo root). Set a Root Directory and build filters per service; pnpm behaviour itself is UNVERIFIED.
- Static sites and web services in the same workspace; all share one dashboard and bill.

Estimated monthly cost (list prices on 2026-11-26): API $7 + storefront $7 + database $6 = **$20**, plus the domain. Static site $0 plus any workspace overage. Needs the owner's approval before creating services.

Recommended order:

1. Choose and buy a domain (owner decides name; Q31). Use subdomains of one parent so the `__Host-sid` cookie rules and D30 hold, for example `shop.` (storefront), `app.` (portal), `api.` (API), or the bare domain for the shop.
2. Staging first on Render: Postgres + API web service (paid, so pre-deploy works), storefront web service, portal static site, each with its Root Directory and build filters.
3. Set the environment variables below; `CORS_ORIGINS` lists the storefront and portal origins; set `TRUST_PROXY` after testing.
4. Create the Turnstile widget with the production hostnames; set the secret and site key.
5. Create the manager (`create-manager`), run the release smoke test on a real phone.
6. Production: same steps with the production database; take a backup before the first migration.
7. Only then post the storefront link on Facebook and test it in the Facebook in-app browser on real phones (no Facebook integration exists in code, D4).

Sources: [Render static sites](https://render.com/docs/static-sites), [Render Next.js](https://render.com/docs/deploy-nextjs-app), [Render redirects and rewrites](https://render.com/docs/redirects-rewrites), [Render monorepos](https://render.com/docs/monorepo-support), [Vercel Terms](https://vercel.com/terms), [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Render pricing](https://render.com/pricing), [Render Postgres backups](https://render.com/docs/postgresql-backups), [Prisma on Render](https://www.prisma.io/docs/orm/v7/prisma-client/deployment/traditional/deploy-to-render), [Turnstile plans](https://developers.cloudflare.com/turnstile/plans), [KeNIC registration](https://kenic.or.ke/ke-domain-registration-process/).

## Staging on Render: what was done and learned (2026-11-27)

Tested by actually deploying (frankfurt, all paid): `oadl-db-staging` (Postgres 18, 0.1c-256mb, 1 GB), `oadl-api-staging` (0.5c-512mb), `oadl-storefront-staging` (0.5c-512mb). Portal static site not yet created.

- **API service:** Build `NODE_ENV=development pnpm install --frozen-lockfile && pnpm --filter api build`; Pre-Deploy `pnpm --filter api exec prisma migrate deploy` (worked: all migrations applied); Start `pnpm --filter api start:prod`; Health Check Path `/health`. Env: `NODE_VERSION=24`, `NODE_ENV=production`, `DATABASE_URL` (**internal** URL), `CAPTCHA_SECRET`, `CORS_ORIGINS`, `CASH_COUNT_FROM` (optional, D69: the first day counted for cash still held by agents; set it to the go-live day so test payments are left out), and for Web Push (optional) `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` address, not localhost). Render detected port 10000 by itself. First deploy took about 3 minutes.
- **Storefront service:** Build `NODE_ENV=development pnpm install --frozen-lockfile && pnpm --filter storefront build`; Start `pnpm --filter storefront start:prod`. `NEXT_PUBLIC_*` values are baked in at build time, so changing one needs a redeploy.
- **Staging Turnstile:** Cloudflare's published test keys (always pass): site key `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA` (verified in Cloudflare's testing docs). They give no real bot protection: replace both before launch.
- **Do not run one-off commands in Render's web shell on a 512 MB service.** `create-manager` ran the instance out of memory ("Ran out of memory (used over 512MB)"), the shell disconnected silently and the API restarted. Run `prisma db seed` and `create-manager` from a developer machine instead, with `DATABASE_URL` set to the database's **External** URL for that command only, adding `?sslmode=require` (pg treats it as verify-full; a harmless warning is printed). Close the terminal afterwards.
- **Database inbound rule (done 2026-12-05):** Render creates the rule as `0.0.0.0/0`. On `oadl-db-staging` the database's own rule list is now empty, and the Dashboard banner reads "All internet traffic is blocked by PostgreSQL inbound IP rules"; the API's `/health` (which runs `SELECT 1`) still answers ok over the private network. To seed or run `create-manager` from a developer machine, add your current IP under **Networking, PostgreSQL Inbound IP Rules, Add source**, run the command, then delete the rule again. Repeat the check for the production database when it exists.
- **Removing old customer details (D66, script added 2026-12-16):** `apps/api/scripts/remove-old-customer-details.ts` removes the name, phone, location and order notes of customers whose last order is more than 2 years old; order numbers, items, amounts, payments and dates stay. Count first with `pnpm --filter api remove-old-customer-details`; change with `CONFIRM_DATABASE_HOST=<the printed host> pnpm --filter api remove-old-customer-details -- --apply`. It cannot be undone: take a backup first. It is not scheduled; nobody has run it on the live database. No order is 2 years old yet, so it would change nothing before late 2028.
- **Clearing test orders before real use (script added 2026-12-09):** `apps/api/scripts/clear-test-data.ts` deletes every order with its items, history, payments, returns, stock moves (all agents' stock goes back to zero), notifications and outbox tasks (SMS and sheet sync), and every agent expense and cash hand-over (no agent shows cash still held). Rows already written to the Google Sheet stay there: remove test rows from the sheet by hand. It keeps users, sessions, agents (counties, duty status), products, prices, counties and phone alert devices. It cannot be undone, so:
  1. In Render, open the database, **Recovery**, **Create export**, and wait until the export is listed (kept 7 days).
  2. Add your current IP under **Networking, PostgreSQL Inbound IP Rules** (as above).
  3. On your machine, in `apps/api`, set the URL without saving it in your shell history: `read -rs DATABASE_URL` (paste the **External** URL with `?sslmode=require` added, then Enter), then `export DATABASE_URL`.
  4. Count first: `pnpm clear-test-data`. Check the printed host is the right database and the counts look like test data.
  5. Delete: `CONFIRM_DATABASE_HOST=<the printed host> pnpm clear-test-data --delete`. It runs in one transaction and prints the rows left (expect 0).
  6. `unset DATABASE_URL`, delete the inbound IP rule, close the terminal.
  7. Give agents stock again on the Stock page before assigning orders: auto-assign needs stock.
- Seed is silent on success. Check with `GET /counties` and `GET /products` on the API.
- Still open: portal sign-in needs the portal and API on one parent domain (D30, Q31); `TRUST_PROXY` value; real Turnstile keys; backups restore test.

## Portal online and the domain (2026-11-28)

- **Portal on Render (tested):** Static Site `oadl-portal-staging`; build `pnpm install --frozen-lockfile && pnpm --filter portal build`, publish `apps/portal/dist`, `NODE_VERSION=24`, `VITE_CAPTCHA_SITE_KEY`; `VITE_API_URL` unset so the portal calls `/api`. Rewrite rules in this order: `/api/*` to `https://oadl-api-staging.onrender.com/*`, then `/*` to `/index.html`. Add the portal's address to the API's `CORS_ORIGINS`. Manager and agent sign-in, agent registration and approval were tested on the onrender.com address and work through the rewrite. Render's page says a rewrite destination may be a full public URL ([Render redirects and rewrites](https://render.com/docs/redirects-rewrites)); it does not describe cookies, which is why this was tested rather than assumed. Caveat: the API may see all visitors as one address through the rewrite (rate limits, `TRUST_PROXY`: UNVERIFIED).
- **DNS:** hosting.com has no DNS editor for a domain-only purchase, so the zone is on free Cloudflare and the domain's nameservers were changed to the two Cloudflare ones. Records, all **DNS only** (grey cloud) so Render can verify and issue certificates: `CNAME @` and `CNAME www` to the storefront's `onrender.com` address, `CNAME app` to the portal's. Cloudflare SSL/TLS mode **Full**. No `AAAA` records. Sources: [Render custom domains](https://render.com/docs/custom-domains), [Render with Cloudflare](https://render.com/docs/configure-cloudflare-dns).
- **Render limit seen:** each service shows "2 / 2 custom domains included with your workspace plan" with root, `www` and `app` added (the root and `www` pair appears to count once; UNVERIFIED). A further custom domain may need a plan change.
- **Live on 2026-11-29 (staging data):** Cloudflare zone Active (SSL/TLS Full), Render shows both custom domains verified with certificates issued. `https://oadl.co.ke` (storefront, `www` redirects to it) and `https://app.oadl.co.ke` (portal) load. Real Turnstile widget created in Cloudflare with hostnames `oadl.co.ke`, `app.oadl.co.ke` and the two `onrender.com` staging addresses; site key set on storefront and portal, secret on the API (order of change: site keys first, secret last). `CORS_ORIGINS` lists the two custom origins and the two staging origins; `NEXT_PUBLIC_SITE_URL` is one address only (a comma list broke the storefront build with `ERR_INVALID_URL`).
- **Still to do after Cloudflare shows Active and Render verifies:** update `CORS_ORIGINS` and the storefront's API and site addresses (`NEXT_PUBLIC_*`, redeploy), real Turnstile keys and hostnames, `TRUST_PROXY` test, phone-alert test on a real phone.

## Releasing a change: checklist (tested 2026-12-03)

Render builds from `main`. Branch `main` is protected (`protect-main` ruleset): changes arrive only through a pull request whose two CI checks pass (`.github/workflows/ci.yml`).

1. **Merge the pull request** on GitHub once both checks are green.
2. **API first** (it owns the database): Render, `oadl-api-staging`, Deploys. Check the live commit is the merge commit (auto-deploy may already have done it); otherwise Manual Deploy, Deploy latest commit. In the log, Pre-Deploy (`prisma migrate deploy`) lists any new migration, or says "No pending migrations to apply" when an earlier deploy already applied them. Finish at "Your service is live".
3. **Check the API:** `https://oadl-api-staging.onrender.com/health` answers `{"status":"ok"}`. For a new route, open it and compare with the expected answer (for tracking: `/track/abcdefghijklmnopqrstuv` answers `{"message":"Order not found",...,"statusCode":404}`; "Cannot GET" would mean old code).
4. **Storefront** (`oadl-storefront-staging`) and **portal** (`oadl-portal-staging`): same commit under Deploys. `NEXT_PUBLIC_*` and `VITE_*` values are fixed at build time, so after changing one, Manual Deploy that service.
5. **Try it on the live site** with one fake order (fake name, own phone) and cancel it afterwards.

Migrations only add things so far; read each new migration before deploying and ask before any that deletes data (`AGENTS.md` section 9). A failed deploy leaves the previous version running. The database has point-in-time recovery on the paid plan (see above).

**Customer tracking link, tested live 2026-12-03 (D49):** order placed on `oadl.co.ke`; the confirmation page showed the link, a Copy button and the keep-private note; the tracking page showed only the order number and "We have received your order."; in the manager portal the order page showed "Copy tracking link"; after Confirm the tracking page said "Your order is confirmed."; after Cancel it said "This order was cancelled." Not yet tested: a real phone, Facebook's in-app browser, the Dispatched and Delivered wording.

## Before go-live (blocking items)

0a. **Manager account and sessions:** there is no default account. Create the one manager (D23) once per environment with `MANAGER_NAME`, `MANAGER_PHONE` and `MANAGER_PASSWORD` set for that command only, then `pnpm --filter api create-manager`; it refuses to run if a manager exists. Set `CORS_ORIGINS` to the portal origin(s). Sessions live in PostgreSQL (the package refuses in-memory sessions in production). The `__Host-sid` cookie needs HTTPS and the API and portal on the same parent domain (D30, Q31 open).
0. **Public order endpoint protection:** `POST /orders` is rate limited (10 a minute per IP, 120 a minute for other routes, in memory, so correct for **one** API instance only) and verified with Cloudflare Turnstile. Before go-live: (a) **set `TRUST_PROXY` correctly** (done 2026-12-15: `TRUST_PROXY=2`, tested on the storefront path, see "TRUST_PROXY and the client address"). Behind Render's proxy every visitor otherwise looks like the same IP and shares one limit, so real customers get blocked together. Read Render's current documentation and test with two phones; the right value is UNVERIFIED. (b) Create the Turnstile widget with the production hostnames and set `CAPTCHA_SECRET` and the site key. (c) Check Turnstile's current pricing and limits (UNVERIFIED). (d) Tune the limits with real ad traffic: many Kenyan mobile users can share one public IP. (e) If the API ever runs on more than one instance, move the rate-limit store out of memory.
0b. **Browser security headers (2026-12-05 audit):** the storefront sends `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a `Permissions-Policy` and an enforced `Content-Security-Policy` header from `apps/storefront/next.config.ts` (enforced since 2026-12-16, security review L1, after a local production build showed no violation in Chrome). Vercel adds `Strict-Transport-Security: max-age=63072000` itself ([Vercel response headers](https://vercel.com/docs/headers/response-headers)). After each storefront deploy that touches scripts, images or the API address, place one test order with DevTools open and look for "violates the following Content Security Policy" messages; if one appears, roll back in Vercel and add the missing origin to `next.config.ts`. The portal is a Render Static Site, which cannot set headers in code. Add these in the Render Dashboard, portal service, **Headers** tab, one rule each with path `/*` (values come from `apps/portal/src/security-headers.ts`, and its test checks this list):
   - `Content-Security-Policy` = `default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
   - `Strict-Transport-Security` = `max-age=63072000`
   - `X-Frame-Options` = `DENY`
   - `X-Content-Type-Options` = `nosniff`
   - `Referrer-Policy` = `strict-origin-when-cross-origin`
   - `Permissions-Policy` = `camera=(), microphone=(), geolocation=()`

   The policy above is for the `/api` rewrite (`VITE_API_URL` unset, as on staging). If the portal is ever pointed at the API directly with `VITE_API_URL`, `connect-src` must also list the API's `https://` and `wss://` origins: run `portalCsp(url)` from that file. **Enforced since 2026-12-16 (security review L1):** a production build served with these headers showed no violation in Chrome on sign-in, registration and every manager and agent page. **To do in the Render Dashboard** (code cannot set it): rename the `Content-Security-Policy-Report-Only` rule to `Content-Security-Policy` and add the `Strict-Transport-Security` rule. Then sign in, turn on phone alerts and wait for a live pop-up with DevTools, Console open; if a "violates the following Content Security Policy" message appears, rename the rule back and report the message. Docs: [Render static site headers](https://render.com/docs/static-site-headers) (read 2026-12-11). Render's [Blueprint spec](https://render.com/docs/blueprint-spec) has a `headers` field for static sites, but this project has no `render.yaml`; adopting one is a separate decision. Render does not add HSTS to static sites; a custom header is the way ([Render community answer pointing to static site headers](https://community.render.com/t/enforcing-hsts/24249)). The value covers this host only (no `includeSubDomains` or `preload`), like Vercel's default for the shop.
0c. **Live pop-up (N2) through the rewrite (UNVERIFIED until done):** after deploying API and portal, sign in to the portal as the manager in a desktop browser, open DevTools, Network, filter **WS**, and reload. A row `live` with status **101** means the WebSocket passed through Render's `/api/*` rewrite. Then place a test order on the storefront (and cancel it): a pop-up should appear within a few seconds. If the `live` row fails (no 101, or it closes at once with 1006), the rewrite does not pass WebSockets: alerts still arrive through the 20-second check, and the fix (pointing the portal straight at the API with `VITE_API_URL`, which changes how the sign-in cookie travels) needs Geofry's decision. Record the result in `docs/TEAM_TASKS.md`.
1. **Plan terms (Q7):** the API must run on a **paid, always-on Render instance** (free instances sleep after 15 minutes, which would break real-time pop-ups and the outbox worker), and the database must be a **paid Postgres** (Render's free Postgres expires after 30 days and has no backups). Vercel Hobby is non-commercial, so the storefront and portal run on Render (decision above); read Render's terms for commercial use of static sites (UNVERIFIED).
2. **Backups:** confirm what backups the chosen database plan includes and test a restore. Plan confirmed 2026-12-16: `oadl-db-staging` is on paid `0.1c-256mb` with point-in-time recovery; restore test steps and status in [`ROLLBACK_AND_ALERTS.md`](ROLLBACK_AND_ALERTS.md) (not yet run).
3. **Prisma and Render Postgres:** read current documentation on connection strings (internal vs external URL), connection limits and migrations on Render before configuring `DATABASE_URL`. Region choice (closest to Kenya that Render offers) is to be checked (Q28). Production applies migrations with `prisma migrate deploy`, never `migrate dev` (this is Prisma's usual production command; confirm it in the current docs and decide where it runs on Render, for example a pre-deploy step).
4. **CORS and cookies:** allow only the storefront and portal origins.
5. **SMS provider** set up and sender name approved if required (Q6).
6. **Google Sheet sync**: `GOOGLE_SHEET_ID` and one way in set (`docs/INTEGRATIONS.md`): the Apps Script bridge, Render OIDC, or a JSON key (both of those need a service account shared on the sheet), and each agent linked to their `SYSTEM:` tab in the portal (Agents, Sheet tab).
7. **Manager account** created with a strong unique password. No default credentials.
8. **Domains and HTTPS** for the storefront, portal and API.
9. **Node version and port on Render:** NestJS's docs say the app needs Node 20.19+ or 22.12+; the API is developed on Node 24. Check how Render selects the Node version and which `PORT` it provides (the API already reads `process.env.PORT`), and pin the version so production matches development.
10. **Build command:** the API's `build` script runs `prisma generate --no-hints` before `nest build`, because the generated client is not committed. `prisma generate` was verified to work without `DATABASE_URL`. Always keep `--no-hints`: without it the Prisma CLI shows an interactive prompt (about installing AI agent skills) that may stall a non-interactive build (not verified on Render).
11. **pnpm build-script approval:** pnpm 11 blocks dependency install scripts by default. `pnpm-workspace.yaml` (committed) sets `allowBuilds` to `true` for `prisma` and `@prisma/engines`. Confirm that Render's pnpm honours it (unverified) and that the Prisma engine download is not blocked by the build environment.
12. **PostgreSQL version:** local development is on 18.4; Render supports 18 (D18).

## TRUST_PROXY and the client address

Status (2026-12-15): **`TRUST_PROXY=2`** is set on `oadl-api-staging` (the live API) and passed the two-phone test on the storefront path; the portal's `/api` path is not tested yet. See "Result" at the end of this section. The research and procedure below are kept as the record (decided by Geofry on 2026-12-06: run the test on the live staging API).

**Why it matters.** `POST /orders` is limited to 10 a minute per client address (`apps/api/test/rate-limit.e2e-spec.ts`). `apps/api/src/main.ts` sets Express's `trust proxy` from `TRUST_PROXY`, read by `parseTrustProxy()` in `apps/api/src/config/trust-proxy.ts`. Too low and every visitor shares one address, so one bucket. Too high and a visitor can type their own address into `X-Forwarded-For` and get a fresh bucket each time.

**What Express documents** ([Express behind proxies](https://expressjs.com/en/guide/behind-proxies/), read 2026-12-06):
- A number is a hop count. `req.socket.remoteAddress` is the first hop and the rest are read from `X-Forwarded-For` from right to left. `0` means no proxy, which is also the default (`false`).
- `true` takes the left-most `X-Forwarded-For` entry as the client, which is only safe if the last trusted proxy removes or overwrites that header.
- For a number, Express warns that there must not be several paths of different lengths to the app, otherwise the client may be fewer hops away than the setting and can supply any value.
- An address, subnet or keyword (`loopback`, `linklocal`, `uniquelocal`) is also accepted.

`parseTrustProxy()` accepts a number or a keyword or address list, and refuses the text `true` and `false`: with those Express stops startup with `invalid IP address: true`, and `true` would be unsafe anyway.

**What the local tests show** (`apps/api/src/config/trust-proxy.spec.ts`, `apps/api/test/trust-proxy.e2e-spec.ts`). With a header of `forged, real-visitor, edge` and the connecting socket playing the proxy:

| TRUST_PROXY | Address the limiter would use |
|---|---|
| not set | the proxy itself (everyone shares one address) |
| 1 | `edge` |
| 2 | `real-visitor`; a forged first entry changes nothing |
| 3 | `forged`; the visitor chooses their own address |
| `true` / `false` | the API refuses to start |

The header contents in those tests are an **assumption** about what Render and Cloudflare send, not something Render documents.

**What Render documents.** No reference page found on 2026-12-06 says what `X-Forwarded-For` or any client-IP header contains for web services, or how many proxies sit in front of the app: **not documented** (search https://render.com/llms.txt for `X-Forwarded-For` and `True-Client-IP` again before relying on this). Third-party sources only, not authoritative:
- Render's article on DDoS handling (https://render.com/articles/how-render-handles-ddos-attacks) says requests pass through Cloudflare and Render's load balancers, and its example sets `trust proxy` to 1.
- A Render community thread (https://community.render.com/t/accessing-client-ips-in-a-node-express-app/36282) reports that Render appends to a client-supplied `X-Forwarded-For` instead of replacing it, and points to a `True-Client-IP` header.
- A GitHub issue in another project (https://github.com/FullmetalBober/Indexterity/issues/574) reports the order `client, Cloudflare edge` on Render.

The candidate from this evidence is 2 (one Cloudflare hop and one Render hop, each appending once). Nothing here proves it.

**Two paths, one setting.** The storefront calls the API directly, while the portal reaches it through the portal's `/api` rewrite, which may add a hop. Express's warning about paths of different lengths applies. The rate-limited public order form is the storefront path, so test that path first. If the two paths give different results, do not guess: the options (for example reading a dedicated client-IP header) need a code change and Geofry's decision.

### Two-phone test on staging (Geofry, task G2)

Needs: two phones on **different networks** in the same city (one on mobile data, one on Wi-Fi), both able to run `curl` (for example Termux on Android); the staging API (`https://oadl-api-staging.onrender.com`) with rate limiting ON. No order is created: an empty JSON body is rejected with 400 before anything is saved (the rate limit runs before validation, which `rate-limit.e2e-spec.ts` relies on). No secrets are needed. A wrong value can lock a visitor out for a minute, so use staging only.

For each candidate value N (start with 1, then 2): set `TRUST_PROXY=N` on staging, redeploy, wait until it is live, then:

1. **Shared-bucket test.** Phone A sends 11 requests within a minute:
   ```bash
   for i in $(seq 1 11); do curl -s -o /dev/null -w "%{http_code} " -X POST "$STAGING_URL/orders" -H 'Content-Type: application/json' -d '{}'; done; echo
   ```
   Expected: ten `400`s then `429`. In the same minute phone B sends ONE request (a single `curl`). `400` means B has its own bucket (good). `429` means A and B share one, so the value is too low.
2. **Forgery test.** Wait a minute. On phone A send 15 requests, each with a different made-up header:
   ```bash
   for i in $(seq 1 15); do curl -s -o /dev/null -w "%{http_code} " -X POST "$STAGING_URL/orders" -H 'Content-Type: application/json' -H "X-Forwarded-For: 198.51.100.$i" -d '{}'; done; echo
   ```
   A `429` appears: the forged header did not give a fresh bucket (good). Only `400`s: a visitor can dodge the limit, so the value is too high.
3. Repeat step 1 three times. Cloudflare can serve both phones from different edge addresses, so a too-low value can pass once by luck.
4. Repeat 1 and 2 through the portal's `/api` path (the portal's address plus `/api/orders`).

Pick the N where step 1 shows separate buckets every time and step 2 shows `429`. Write the result here with the date and the URLs tested. If no value passes on both paths, leave `TRUST_PROXY` as it is and tell Mark: the fix is a code change.

### Result (2026-12-15)

Run by Geofry against `https://oadl-api-staging.onrender.com/orders` (the API address the storefront calls), from a Windows laptop (PowerShell, `curl.exe`, `1..11 | ForEach-Object { ... }`) and an Android phone on mobile data (Termux). Empty JSON bodies, so no orders were created.

| TRUST_PROXY | Step 1, laptop (11 requests) | Step 1, phone (same minute) | Step 2, forged `X-Forwarded-For` (15 requests) |
|---|---|---|---|
| 1 (set 2026-12-13) | eleven `400`s, no `429`: the limit never triggered, so the address it read changed from request to request | `400` | not run |
| 2 (set 2026-12-15) | ten `400`s then `429` | `400`, so the phone has its own bucket | ten `400`s then five `429`s, so a forged header does not give a fresh bucket |

Value kept: **2**. Not yet done: step 3 (repeat step 1 three times) was run once per value, and step 4 (the portal's `/api` path) is not tested; portal users may still share one address through the rewrite.

## Environment variables (names only; never commit values)

| Variable | Used by | Purpose |
|---|---|---|
| `DATABASE_URL` | api | PostgreSQL connection |
| `GOOGLE_SHEET_ID` | api | Target spreadsheet: the part of its address between `/d/` and `/edit`. With one sign-in below, switches the Google Sheet sync on (D58); without: off, nothing is queued |
| `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT_EMAIL` | api | Render OIDC sign-in to Google, no key (Render Pro; `docs/INTEGRATIONS.md`). Render then sets `GOOGLE_APPLICATION_CREDENTIALS` itself during the deploy |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | api | Or: the service account's JSON key, as JSON or base64 of it. Wins over the other two. Secret; never commit |
| `GOOGLE_SHEET_SCRIPT_URL`, `GOOGLE_SHEET_SCRIPT_SECRET` | api | Or: the Apps Script bridge's `/exec` address and its shared secret (32+ characters, the script's `OADL_SECRET`). No Google Cloud project or paid plan needed. Wins over OIDC. Secret; never commit |
| `SMS_PROVIDER` | api | `celcom` (real sending, Celcom Africa, D56) or `log` (sends nothing, for staging and local). Empty or unknown: SMS is off and nothing is queued |
| `CELCOM_API_KEY`, `CELCOM_PARTNER_ID` | api | Celcom credentials, from its dashboard ("GET API KEY & PARTNER ID"). Secret; never commit |
| `SMS_SENDER_ID` | api | The sender name approved for the company (for example `OADL`) |
| `CAPTCHA_SECRET` | api | Bot-protection verification (Cloudflare Turnstile secret key, D22) |
| `CAPTCHA_HOSTNAMES` | api | Optional. Comma-separated hostnames a bot-check token may come from, for example `oadl.co.ke,www.oadl.co.ke,app.oadl.co.ke` (the storefront and portal addresses customers and staff use). A token solved on any other page is refused. Empty: not checked. If orders or sign-ins start failing with "Bot check failed" right after setting it, the list is missing an address; the API log names the hostname it saw |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | api | Web Push for the portal. Off when any of the three is empty. The private key is secret; never commit |
| `NEXT_PUBLIC_API_URL` | storefront | API base URL, no trailing slash. Required in production (the build fails loudly if it is missing). The browser calls the API directly, not through Vercel, so the rate limit sees each customer's own IP |
| `NEXT_PUBLIC_SITE_URL` | storefront | The storefront's public address, used for link-preview (Open Graph) URLs |
| `NEXT_PUBLIC_CAPTCHA_SITE_KEY` | storefront | Public Turnstile site key |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | storefront | Manager WhatsApp number (digits only) |
| `VITE_API_URL` | portal | API base URL |
| `VITE_STOREFRONT_URL` | portal | Storefront's public address (one URL, no path). Used only for the manager's "Copy tracking link" button; if unset the button is hidden |
| `VITE_CAPTCHA_SITE_KEY` | portal | Turnstile site key (public) for the agent registration and sign-in pages; required in production (without it nobody can sign in) |
| `CORS_ORIGINS` | api | Browser origins allowed to call the API, comma separated, no paths: the portal (session cookie, D30) **and the storefront** (the public order form posts to the API from the browser, so its origin must be listed or the API refuses it). Empty means none. Also used as the CSRF trusted origins |
| `TRUST_PROXY` | api | How many proxies, or which addresses, to trust for the client IP (Express `trust proxy`). `2` on Render (tested 2026-12-15, see "TRUST_PROXY and the client address") |
| `NODE_ENV`, `PORT` | api | Runtime mode and listening port (Render sets `PORT`; the default is 3000) |
| `RATE_LIMIT_DISABLED` | api | Set only by the API end-to-end tests. Never set it in any deployed service |
| `MANAGER_NAME`, `MANAGER_PHONE`, `MANAGER_PASSWORD` | api | Used once, on the command line, by `pnpm --filter api create-manager`. Not kept in any file or service |

The root [`.env.example`](../.env.example) lists every variable above with a placeholder value, grouped by the file each app reads (`apps/api/.env`, `apps/portal/.env`, `apps/storefront/.env.local`). Keep it, and each `apps/*/.env.example`, in sync with this table.

## Release checklist

- CI green: lint, typecheck, unit and e2e tests.
- Database migration reviewed; a backup taken before applying to production.
- Seed data (counties, products, prices) confirmed with the client (Q2, Q4).
- Smoke test: place an order, assign, dispatch, deliver, check the stock ledger, the SMS and the sheet row.
- Health endpoint `GET /health` returns `{"status":"ok"}` (200; 503 if the database is down); set it as the Render health check path; error tracking and log access in place.
- Rollback plan written down: [`ROLLBACK_AND_ALERTS.md`](ROLLBACK_AND_ALERTS.md) (for review, 2026-12-16).

## Operations

- Monitor failed outbox items daily until the system is trusted.
- Review manager and agent accounts monthly; deactivate leavers immediately.
- Rotate secrets if a device or person with access changes.
