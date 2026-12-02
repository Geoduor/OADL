# Sheryl: frontend brief

Read first, in this order: `CONTRIBUTING.md`, `AGENTS.md`, `docs/OPEN_QUESTIONS.md`, `apps/storefront/AGENTS.md`. Then skim `docs/REQUIREMENTS.md` and `docs/ORDER_LIFECYCLE.md`.

## What OADL is

A Kenyan company sells herbal medicines nationwide through 7 to 10 field agents. Customers order on a storefront (payment on delivery). The manager assigns orders to agents. Agents use a phone app to mark orders dispatched, delivered, unresponsive or rescheduled. The live site is `oadl.co.ke`; the manager and agent portal is `app.oadl.co.ke`. **Do not place test orders or register test accounts on the live sites.** Work locally.

## What you own

- `apps/portal`: React 19, Vite 8, React Router 7, Vitest, oxlint. The agent side is a mobile-first PWA.
- `apps/storefront`: Next.js 16 (App Router), React 19, Vitest, oxlint. Plain CSS, English only (D39).

You do not change `apps/api`. If you need an API change, tell Geofry and Mark what you need and why.

## Frontend rules

- Show text as plain text (React text nodes). Never use `dangerouslySetInnerHTML` or `innerHTML`; when you must work with the DOM directly, use `textContent`.
- The server prices every order. Never send or trust prices, totals, roles or user IDs from the browser.
- Do not rely on browser storage in the storefront (Facebook's in-app browser, US-9).
- Storefront wording lives in `apps/storefront/src/lib/copy.ts`. It is neutral placeholder text until the client approves it (Q14). **Write no benefits, no health claims and no product descriptions.**
- No new features, no new dependencies without asking Geofry. Do not change statuses, payment rules or stock rules.
- Screenshots and test data must be fake. Never include a real customer name, phone or address.
- The portal has no `AGENTS.md` yet. Follow the style of the files already in `apps/portal/src`.

## Running it locally

Follow `README.md`: PostgreSQL locally, `apps/api/.env`, `pnpm dev:api`, then `pnpm dev:portal` (http://localhost:5173, proxies `/api` to the API) and `pnpm dev:storefront` (http://localhost:3001, needs `CORS_ORIGINS=http://localhost:3001` in `apps/api/.env`). You will need a manager and a couple of agents; ask Geofry or Mark how to create local ones with fake names and numbers. Never use real people.

## Your tasks

### F1: Loading, empty and error states, plus an accessibility pass on the agent screens
Files: `apps/portal/src/routes/agent/` (`AgentHomePage`, `AgentOrdersPage`, `AgentOrderPage`, `AgentHistoryPage`, `AgentStockPage`) and `apps/portal/src/styles.css`.
- Every screen shows something sensible while loading, when the list is empty, and when the API call fails (no blank screen, no raw error text, no stack trace).
- Buttons and inputs are reachable and have visible focus; every input has a label; colour contrast is readable outdoors on a small phone.
- Keep the wording plain and consistent with what is already in the portal. Do not rename statuses.
- Done when: lint, typecheck and tests pass; you list each screen and state you checked; tests added for any logic you pull into `src/lib`.

### F2: Service worker `pushsubscriptionchange` handler
File: `apps/portal/public/sw.js` (and `apps/portal/src/lib/push.ts` if needed). Background: agents get phone alerts through Web Push. A browser can replace a device's subscription, and the server then holds a dead one (see N4b in `docs/ROADMAP.md`).
- **Read the current MDN and W3C documentation for the `pushsubscriptionchange` event before you write code, and link it in the PR.** Browser support is not confirmed in this repo. If it is unreliable, say so and propose the smallest safe alternative instead of guessing.
- The public key endpoint is `GET /push/public-key`; subscriptions are saved with `POST /push/subscribe` (own devices only, cookie session). Do not change either.
- Done when: the handler is small, handles failure quietly, does not log personal data, and the PR says exactly how you tested it and what you could not test (for example on a real iPhone). Geofry tests on a real phone.

### F3: Storefront speed and accessibility check on a mid-range Android phone
Files: `apps/storefront/src`.
- Run Lighthouse (mobile) against your **local** storefront build (`pnpm build` then start), and, read-only, against the live landing page. Do not submit an order on the live site.
- Record the scores and the top issues in the PR. Fix those that are small and in scope (image sizes, layout shift, labels, tap-target size). Do not add libraries.
- Read the Next.js docs bundled in `node_modules/next/dist/docs/` first; this Next.js version differs from older ones (`apps/storefront/AGENTS.md`).
- Done when: before and after numbers are in the PR, and the order form still works.

### F4: Facebook in-app browser test plan (US-9)
Deliverable: `docs/FACEBOOK_INAPP_TEST.md`. Customers will open the storefront link from Facebook's in-app browser, which behaves differently from Chrome or Safari. This is **UNVERIFIED** in this repo.
- Write a step-by-step checklist: open the link from a Facebook post on real Android and iPhone, view the page, change the bundle, fill and submit the form, use the WhatsApp button (`wa.me`) and a `tel:` link, and check the link preview (title, image) in Meta's current sharing tools.
- **Read Meta's current documentation for the link-preview and debugging tools, and link it.** Do not state facts about Facebook that you have not checked.
- You may run the page-viewing steps yourself. A real order submission needs Geofry to be present, because it creates a real order on the live site and he cancels it afterwards.
- Done when: Geofry can run the plan without asking you anything, and each step has a "pass or fail, what you saw" line.

## When you finish a task

Tick it in `docs/TEAM_TASKS.md` in the same PR, run lint, typecheck and tests, and open the PR using the template. Ask Geofry when anything is unclear.
