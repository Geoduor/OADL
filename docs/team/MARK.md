# Mark: backend brief

Read first, in this order: `CONTRIBUTING.md`, `AGENTS.md`, `apps/api/AGENTS.md`, `docs/OPEN_QUESTIONS.md`. Then `docs/DATA_MODEL.md`, `docs/ORDER_LIFECYCLE.md`, `docs/REQUIREMENTS.md` and `docs/DEPLOYMENT.md`.

## What OADL is

A Kenyan company sells herbal medicines nationwide through 7 to 10 field agents. Customers order on a storefront (payment on delivery). The manager confirms and assigns each order to an agent. Agents mark orders dispatched, delivered (with payment recorded), unresponsive or rescheduled. The database is the source of truth. The live API sits behind `oadl.co.ke` and `app.oadl.co.ke`. **You have no production access and must not call the live API with test data.** Work locally.

## What you own

`apps/api`: NestJS 12 (ESM), Prisma 7.10.1 (pinned), PostgreSQL, Zod validation, `@nestjs/authentication` cookie sessions, Vitest, oxlint. In ESM, relative imports end in `.js`, `__dirname` does not exist (use `import.meta.dirname`), and mocks are `vi.fn()`.

You do not change `apps/portal` or `apps/storefront`.

## Backend rules (from `AGENTS.md`)

- Order status changes go through **one** service method (`OrderStatusService.change`). Nothing else writes `Order.status`.
- Money is integer KES. Phones are E.164. Times are UTC.
- Never trust the client for prices, roles or user IDs. Agents can only read and change orders assigned to them.
- Public responses use an explicit Prisma `select` allow-list.
- Database changes go through Prisma migrations only. Use `migrate dev` locally only.
- Do not log customer names, phones or addresses. Tests use fake data only.
- **Ask Geofry before** changing order statuses, stock rules or pricing logic, adding a dependency or service, or writing a destructive migration. This brief only asks you to test the existing rules, not to change them.
- Run `pnpm --filter api prisma:generate` after cloning or changing `schema.prisma`. The e2e tests need a **local** PostgreSQL and refuse to run otherwise.

## Your tasks

### B1: Acceptance-criteria coverage map and tests for the gaps
Source: `docs/REQUIREMENTS.md` §5 (criteria 1 to 7). Existing tests are in `apps/api/test/` and `apps/api/src/**/*.spec.ts`.
- Write a table in `docs/TEST_COVERAGE.md`: for each criterion, the test file and test name that proves it, or "missing".
- Add tests only for criteria that are really missing. **Criterion 5 (Google Sheets outage and outbox) depends on the unbuilt outbox: list it as blocked and do not build the outbox.**
- Done when: the table is accurate, new tests pass locally with `pnpm --filter api test:e2e`, and each new test fails if you break the rule it checks (say how you checked).

### B2: Unit-test audit for state machine, pricing, assignment and stock
`AGENTS.md` §8 requires unit tests for these four business rules. Existing examples: `order-transitions.spec.ts`, `choose-agent.spec.ts`, `phone.spec.ts`, `order-number.spec.ts`.
- List what is and is not covered per rule, and add the missing unit tests. If a rule is only reachable through the database and cannot be unit-tested without changing code, report it instead of refactoring.
- Done when: the PR lists each rule with its tests, and `pnpm test` passes.

### B3: Backup and restore rehearsal runbook (local, fake data)
Background: Render Postgres keeps backups, and a restore test is still required (`docs/DEPLOYMENT.md`, item 2). The real backup contains customer data and Render access is Geofry's, so **you do not touch real data or Render**.
- Create a local database with fake data, take a logical dump with `pg_dump`, restore it into a second local database with `pg_restore`, then check that row counts and a few sample records match. Prefer the custom (`-Fc`) format.
- **Read Render's current backup page** (linked in `docs/DEPLOYMENT.md`) and the current PostgreSQL docs for `pg_dump` and `pg_restore`, and cite them. Note the Postgres version on Render and match the client tools to it.
- Deliverable: `docs/BACKUP_RESTORE_RUNBOOK.md` with exact steps and a "how to know it worked" section, written so Geofry can repeat it for the real test (task G2).

### B4: `TRUST_PROXY` and client-IP behaviour
Background: the API rate-limits by client IP (10 order submissions a minute per IP). Behind Render's proxy, and behind the portal's `/api` rewrite, every visitor may look like one address. The correct `TRUST_PROXY` value is **UNVERIFIED** (`docs/DEPLOYMENT.md`, go-live item 0; `apps/api/src/main.ts`).
- Read Render's current documentation on request headers and client IPs, and Express's `trust proxy` documentation. Cite both. If the docs do not say, write "not documented" and do not guess.
- Add local tests that send `X-Forwarded-For` with different `TRUST_PROXY` settings and show which IP the rate limiter sees.
- Deliverable: a short section in `docs/DEPLOYMENT.md` with what is documented, what is not, and a **two-phone test procedure on staging** for Geofry to run (task G2). Do not change the production value.

## When you finish a task

Tick it in `docs/TEAM_TASKS.md` in the same PR, run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm --filter api test:e2e`, and open the PR using the template. Ask Geofry when anything is unclear.
