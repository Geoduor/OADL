# OADL: Opembe Aura Distributors Limited

Order, assignment and delivery management for a Kenyan company that sells herbal medicines nationwide through about 7 to 10 field agents. A customer orders on a public storefront (payment on delivery), the manager assigns the order to an agent, and the agent records what happened (dispatched, delivered and paid, unresponsive, rescheduled). The database is the source of truth.

This is a real system for a real client, built by a four-person team as our Power Learn Project Africa capstone. Business rules come only from the client's answers recorded in [`docs/OPEN_QUESTIONS.md`](docs/OPEN_QUESTIONS.md); anything not confirmed there is marked `UNCONFIRMED` and is not built.

## Live

| What                     | Address                                      |
| ------------------------ | -------------------------------------------- |
| Storefront (public shop) | https://oadl.co.ke                           |
| Manager and agent portal | https://app.oadl.co.ke (sign-in required)    |
| API health check         | https://oadl-api-staging.onrender.com/health |

The live site runs on staging-grade Render services with the real domain. Do not place real orders for testing; use fake names and your own phone number, and cancel the order afterwards.

## Screenshots

Taken on the live site. The manager's customer column is covered because it holds real names and phone numbers.

| Storefront                                               | Manager: orders                                            | Agent: home                                           |
| -------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------- |
| ![Storefront home](docs/screenshots/storefront-home.png) | ![Manager order list](docs/screenshots/manager-orders.png) | ![Agent home screen](docs/screenshots/agent-home.png) |

## Features (built and running)

**Storefront** (Next.js, server-rendered so Facebook link previews work)

- Product page with bundle prices read from the database, order form with county choice, Cloudflare Turnstile bot check, idempotency key, pay-on-delivery note and a "Talk to us" WhatsApp button.
- Customer tracking page: no login; each order gets a random 128-bit link that shows only the order number and its status in plain words.

**Manager dashboard** (React + Vite)

- Order list with filters and a detail page with history; confirm, assign (manually or automatically by county and fewest open orders), move to another agent, reschedule, retry, cancel with a reason; create an order on a customer's behalf.
- Agents: approve or reject registrations with county selection, edit counties, link each agent's Google Sheet tab, disable and re-enable.
- Stock: what each agent holds, issue, return and correct stock, full movement history.
- Payments: cash and M-Pesa collected per agent by date range.
- Sync: background tasks (Google Sheet, SMS) that failed, with a "Try again" button.
- Alerts when an agent moves an order on.

**Agent portal** (mobile-first PWA)

- Agents see only their own open orders and stock; mark Dispatched, Delivered (cash or M-Pesa and amount), Unresponsive or Rescheduled.
- Web Push alerts when an order is assigned.

**Platform**

- State machine for order statuses, enforced in one service method that writes history, adjusts stock and creates notifications.
- Cookie sessions with scrypt password hashing, login lockout after repeated wrong passwords, server-side role guards, rate limiting.
- Outbox for background side effects with retries. SMS to customers (received, dispatched, delivered) and to agents (assigned) are sent through it by Celcom Africa, switched off until configured (D56). Order changes are also written to the company's Google Sheet, one `SYSTEM:` tab per agent, switched off until configured (D58).

## Not built yet (and why)

| Item                                       | Reason                                                                                                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Writing to the live Google Sheet | Code is built (D58); waits for the Google service account and each agent's tab link. Layout decided (D51, D52, D58; the client is not yet told) |
| Sending SMS for real                       | Code is built (D56); waits for the "OADL" sender ID registration, Celcom credentials and approved wording                                                                     |
| Online payment (M-Pesa)                    | Client decision is payment on delivery for now (D41)                                                                                                                          |

## Tech stack

| Layer      | Choice                                                                     |
| ---------- | -------------------------------------------------------------------------- |
| API        | NestJS 12 (ESM, TypeScript strict), Zod validation                         |
| Database   | PostgreSQL 18, Prisma 7.10.1 (pinned), migrations only                     |
| Storefront | Next.js 16 (App Router), React 19                                          |
| Portal     | React 19, Vite 8, React Router 7, PWA with service worker                  |
| Tests      | Vitest (unit and API end-to-end), supertest                                |
| Quality    | oxlint, Prettier, TypeScript strict, GitHub Actions CI                     |
| Hosting    | Render (API, storefront, portal, database), Cloudflare (DNS and Turnstile) |

Monorepo with pnpm workspaces: `apps/api`, `apps/portal`, `apps/storefront`. See [`docs/FILE_STRUCTURE.md`](docs/FILE_STRUCTURE.md) and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Setup

Requirements: Node 24 (NestJS needs 20.19+ or 22.12+), pnpm 11.15.0 (pinned through `packageManager`), PostgreSQL 18.

```bash
pnpm install
pnpm --filter api prisma:generate   # the Prisma client is not committed
```

### Local database

1. As the admin user in `psql`:
   ```sql
   CREATE USER oadl WITH PASSWORD '<your local password>' CREATEDB;
   CREATE DATABASE oadl_dev OWNER oadl;
   ```
   `CREATEDB` is needed because `prisma migrate dev` creates a temporary shadow database.
2. Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL`. For hand-testing `POST /orders`, set `CAPTCHA_SECRET` to Cloudflare's public test secret (see [Cloudflare's testing page](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)). Never commit `.env` and never use the test secret in production.
3. From `apps/api`: `pnpm exec prisma migrate dev`, then `pnpm exec prisma db seed` (adds the product and its bundle prices; safe to repeat).
4. Create a manager to sign in with: set `MANAGER_NAME`, `MANAGER_PHONE` and `MANAGER_PASSWORD` for that one command, then `pnpm --filter api create-manager`. There is no default account.

### Run

```bash
pnpm dev:api          # http://localhost:3000
pnpm dev:portal       # http://localhost:5173 (proxies /api to the API)
pnpm dev:storefront   # http://localhost:3001 (add it to CORS_ORIGINS in apps/api/.env)
```

For the storefront, copy `apps/storefront/.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL=http://localhost:3000`.

## Tests

```bash
pnpm lint
pnpm typecheck
pnpm test                    # unit tests, all three apps
pnpm --filter api test:e2e   # API end-to-end tests; needs the local database
```

- Unit tests sit next to the code (`*.spec.ts`, `*.test.ts`) in `apps/api/src`, `apps/portal/src` and `apps/storefront/src`.
- API end-to-end tests are in `apps/api/test` and run against a real local PostgreSQL database with fake data. They refuse to run unless `DATABASE_URL` points at localhost. They cover order creation, the state machine, assignment, stock, delivery and payment, notifications, login lockout and the manager/agent permission boundaries.
- CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests and the API end-to-end tests on every pull request. `main` is protected: changes arrive only through a pull request with both checks passing.

## Deployment

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for the summary and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the full record (environment variables, release checklist, what we learned on Render).

## Documentation map

| File                                            | Purpose                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------ |
| `AGENTS.md`, `CLAUDE.md`                        | Rules for AI coding agents and contributors                              |
| `CONTRIBUTING.md`                               | Team rules: small PRs, no secrets, no real data                          |
| `CONTRIBUTIONS.md`                              | Who did what (capstone)                                                  |
| `docs/REQUIREMENTS.md`                          | Scope, user stories, acceptance criteria                                 |
| `docs/ARCHITECTURE.md`                          | Components, key flows, outbox, security                                  |
| `docs/DATA_MODEL.md`, `docs/ORDER_LIFECYCLE.md` | Entities and the order state machine                                     |
| `docs/INTEGRATIONS.md`                          | Google Sheets, SMS, WhatsApp, push, payments                             |
| `docs/ROADMAP.md`, `docs/TEAM_TASKS.md`         | What is built and who is doing what                                      |
| `docs/OPEN_QUESTIONS.md`                        | Confirmed decisions and open client questions. **Check before building** |

## Sustainable Development Goals

Primary: **SDG 8, Decent Work and Economic Growth**, target 8.2 (higher productivity "through diversification, technological upgrading and innovation") and target 8.3 (support for "the formalization and growth of micro-, small- and medium-sized enterprises"). OADL replaces a phone-and-spreadsheet process for a small Kenyan distributor with an order, stock and payment record that the manager and each agent can trust.

Secondary: **SDG 9, Industry, Innovation and Infrastructure**, target 9.3 (integration of small enterprises "into value chains and markets"): a storefront and delivery workflow that lets a small company reach customers nationwide.

We do not claim an impact on SDG 3 (health): the product copy is neutral placeholder text with no health claims until the client approves wording (D40).

Source: [UN SDG 8](https://sdgs.un.org/goals/goal8), [UN SDG 9](https://sdgs.un.org/goals/goal9) (target wording read 2026-12-07).

## Ground rule

Nothing in these docs may be treated as a business rule unless it is listed as **confirmed** in `docs/OPEN_QUESTIONS.md`. Anything marked `UNCONFIRMED` or `UNVERIFIED` must be checked with the client or the provider before it is built.
