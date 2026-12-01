# Contributing to OADL

OADL is a real production system for a real client, so we work carefully. Read this file, then `AGENTS.md` and `docs/OPEN_QUESTIONS.md`, before you write anything. Your own brief is in `docs/team/`, and the task board is `docs/TEAM_TASKS.md`.

## 1. The five rules

1. **Do not invent.** If a business rule, price, county, rate limit or third-party fact is not in `docs/`, do not guess. Ask Geofry, or write `TODO(confirm): <question>` in code and `UNCONFIRMED` in docs.
2. **Check third-party facts at the source.** Google, Render, Cloudflare, browsers and push services change. Read the current official documentation and link it in your PR.
3. **No production access, no real data.** Work on your own computer with a local database and fake data. Never put real customer names, phones or addresses in code, tests, screenshots or chat.
4. **No secrets anywhere.** Never commit `.env`, and never paste keys, passwords or database URLs in chat, issues, PRs or screenshots.
5. **Small PRs.** One concern per PR, and only work from the current phase (`docs/ROADMAP.md`).

## 2. Who does what

| Person | Role |
|---|---|
| Geofry | Owner. Reviews and merges every PR. Only person with Render, Cloudflare, domain and database access. Talks to the client. |
| Sheryl | Frontend (`apps/portal`, `apps/storefront`) |
| Mark | Backend (`apps/api`) |
| Yego | Documentation (`docs/`, guides, test scripts) |

If a task needs you to change something outside your area, ask first.

## 3. Setting up on your computer

Follow the "Getting started" and "Local database" sections of `README.md`. Short version:

```bash
pnpm install
pnpm --filter api prisma:generate   # after cloning or any change to schema.prisma
pnpm lint && pnpm typecheck && pnpm test
```

Notes:
- Use the pinned versions (`packageManager` in `package.json`; Prisma 7.10.1). Never install `prisma@latest`.
- API end-to-end tests need a **local** PostgreSQL and refuse to run against anything else.
- Use the Cloudflare **test** Turnstile keys from the README locally. Never use them in production.
- Frontend and docs people who do not need the database can still run `pnpm lint`, `pnpm typecheck` and `pnpm test`.

## 4. Doing a task

1. Pick a task from `docs/TEAM_TASKS.md` that is yours and not blocked. Tell Geofry you are starting it.
2. Branch from an up-to-date `main`: `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>` or `test/<short-name>`.
3. Make small commits using Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:` (for example `docs: add agent guide`).
4. Before opening the PR, run `pnpm lint`, `pnpm typecheck` and `pnpm test` from the repo root and fix anything that fails. API changes also need `pnpm --filter api test:e2e`.
5. Open a pull request to `main` and fill in the template. Paste the results of the commands above.
6. Geofry reviews. Answer comments by pushing more commits to the same branch. Do not merge your own PR.

## 5. Ask Geofry before you

- Add a third-party service, a paid dependency or a new top-level package.
- Change order statuses, stock rules or pricing logic.
- Change the Google Sheet layout or write to anything except the mapped columns.
- Write a destructive migration or delete data.
- Touch anything that involves real customer data.
- Add a feature that is not in your task.

## 6. Code and writing standards

- TypeScript strict. No `any` without a comment explaining why.
- Money is integer KES. Phone numbers are stored in E.164 (`+254...`). Times are stored in UTC and shown in `Africa/Nairobi`.
- Show text as plain text (React text nodes, or `textContent` when you work with the DOM directly). Never use `innerHTML` or `dangerouslySetInnerHTML`.
- Never trust the client for prices, roles or user IDs. Authorisation happens on the server.
- Order status changes go through the single service method that enforces the state machine. Do not write `Order.status` anywhere else.
- Database changes go through Prisma migrations only.
- In `apps/api`, relative imports end in `.js` (ESM). In `apps/storefront` they have no extension. Read `apps/api/AGENTS.md` and `apps/storefront/AGENTS.md` before working there.
- Docs: say what is **confirmed** and what is not. Keep decisions and open questions only in `docs/OPEN_QUESTIONS.md`, and only Geofry records a confirmed answer.

## 7. Using an AI assistant

You may use one, but you stay responsible for the result. Give it `AGENTS.md` and this file. Check every third-party fact against the official page yourself, and never paste secrets or real customer data into it.

## 8. When you are stuck or unsure

Write down what you tried and what you expected, and ask Geofry. A clear question is better than a confident guess.
