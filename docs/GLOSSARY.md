# Glossary

Plain meanings of the words used in the code, the docs and the screens. Meanings come from `docs/ORDER_LIFECYCLE.md`, `docs/DATA_MODEL.md`, `apps/api/prisma/schema.prisma` and `docs/OPEN_QUESTIONS.md` (D-numbers are decisions recorded there). Where a meaning is only a proposal, it says so. If this file and those sources disagree, the sources win: fix this file.

## Order statuses

An order is always in exactly one status. Only one service method in the API may change it (`AGENTS.md` section 5).

| Status | Meaning | Who moves an order into it |
|---|---|---|
| `PLACED` | Order received (usually from the shop); the manager has not yet phoned the customer | the customer's order; or the manager sending an unresponsive order back (D32) |
| `CONFIRMED` | The manager phoned the customer and confirmed; not yet given to an agent. The name is a proposal (D21). Orders the manager creates himself start here (D36) | manager |
| `ASSIGNED` | An agent has been chosen, by the manager or by auto-assign | manager |
| `DISPATCHED` | The agent is on the way to the customer | agent |
| `DELIVERED` | Delivered and the payment recorded. **Final** | agent, with payment method and amount (D34) |
| `UNRESPONSIVE` | The customer could not be reached (by the agent, or by the manager at confirmation). Adds one to the order's attempt count | agent or manager |
| `RESCHEDULED` | A new delivery date was agreed; a date is required | agent or manager |
| `CANCELLED` | Order cancelled; a reason is required. **Final** | manager |
| `REASSIGNED` (sheet only) | Not an order status. Shown in the Google Sheet, in the tab of an agent an order was taken from (D58) | the system |

- **Final status:** `DELIVERED` and `CANCELLED`. An order never leaves them; corrections need a separate audited adjustment that is not designed yet (Q15).
- **Transition:** one allowed move from a status to another, for example `DISPATCHED` to `DELIVERED`. Anything not listed is rejected.
- **State machine:** the set of all allowed transitions, who may make each, and what each needs. It lives in `apps/api/src/orders/order-transitions.ts`.
- **Order history:** one row per status change, saying who made it, when, and why (`OrderStatusHistory`). It is never edited.
- **Attempt count:** how many times delivery or contact failed. Goes up on each move to `UNRESPONSIVE` from `PLACED`, `ASSIGNED` or `DISPATCHED`.
- **Reassign:** the manager moves an order to a different agent before it is dispatched (D33).
- **Retry (D32):** the manager sends an `UNRESPONSIVE` order back to `PLACED` or `CONFIRMED`; any agent it had is released. The agent's own retry is `UNRESPONSIVE` to `DISPATCHED`.

## Order fields

| Term | Meaning |
|---|---|
| Order number (`orderNo`) | The human-readable number such as `OADL-261203-5970`. Unique. It is shown to staff and customers, so it is **not** a secret |
| Tracking token (`trackingToken`) | A long random code (22 characters) in the customer's tracking link. It is the secret that lets the customer see their order status without logging in (D49) |
| Idempotency key | A random code the order form sends with every order. If the same form is sent twice (a double tap, a bad connection), the system makes only one order |
| Source | Where the order came from: `STOREFRONT` (the shop) or `MANAGER_CREATED` (the manager entered it) |
| Total (`totalKes`) | The order's price in whole Kenyan shillings. Money is stored as whole numbers, never decimals |
| Scheduled date | The date the delivery is planned for (set on reschedule) |
| County | One of Kenya's 47 counties, picked on the order form so orders can be matched to agents |
| Location | The customer's address in their own words |
| Landing slug, UTM fields | Marketing details (which page and ad campaign the order came from), saved with the order |

## People and roles

| Term | Meaning |
|---|---|
| Manager | Staff role that sees all orders, confirms and assigns them, manages agents and stock, and sees payments |
| Agent | A field person who delivers. Sees only the orders assigned to them and their own stock |
| User status | `PENDING` (self-registered, waiting for the manager's approval, cannot sign in), `ACTIVE` (can sign in), `DISABLED` (cannot sign in; accounts are disabled, never deleted) |
| Approving an agent | The manager activates a pending agent and chooses the counties they cover (D26, D31) |
| County coverage | The list of counties an agent serves. Several agents may serve one county. The real list is still unknown (Q4) |
| Base location | The one place an agent works from, for example Nairobi (D47). Used by people, not yet by the system |
| Auto-assign | A manager button that picks, for a confirmed order, the active agent who covers the county and has enough stock, preferring the one with the fewest open orders. If nobody qualifies it says so and the manager assigns by hand (Q37, Q39) |
| Open order | An order that is not yet `DELIVERED` or `CANCELLED` |

## Stock and payments

| Term | Meaning |
|---|---|
| Stock movement | One line in the stock ledger. Lines are only added, never edited or deleted |
| `ISSUE` | The manager sends units to an agent (adds to their stock) |
| `DELIVERY` | Units leave the agent's stock when an order is delivered |
| `RETURN_TO_STORE` | An agent gives units back to the company (removes from their stock) |
| `ADJUSTMENT` | A manager correction up or down, with a written reason |
| On hand | The units an agent holds: the sum of their stock movements for that product. Never stored as one number |
| Reserved | Units on an agent's open orders (`ASSIGNED`, `DISPATCHED`, `RESCHEDULED`, `UNRESPONSIVE`) |
| Available (free) | On hand minus reserved. Assigning an order needs enough available stock, but the manager may override with a warning |
| Bundle | A price for a fixed quantity of one product, for example 1, 2 or 3 units at 3,999 / 5,500 / 7,000 KES for PROSTGUARD (unconfirmed prices, Q2). The shop offers only defined bundles |
| Payment on delivery | The customer pays the agent when the order arrives, in cash or M-Pesa (D34, D41). Online payment is not built |
| Payment record | One row written when an agent marks an order delivered: method (`CASH` or `MPESA`) and the amount collected. A different amount from the order total is flagged, not blocked |
| Settlement | The agent sending the collected money, less the day's expenses, to the manager by M-Pesa before 9 PM; the manager confirms receipt. Built 2026-12-16 (D69) |

## Behind the scenes

| Term | Meaning |
|---|---|
| Outbox | A to-do list in the database for things that happen **after** an order changes, such as updating the Google Sheet or sending an SMS. The to-do is saved together with the order change, and a background worker does it later. A failure never fails or cancels the order (D43) |
| Outbox item | One entry on that list: its type (`SHEET_UPSERT_ORDER` or `SMS_DISPATCH`), its status and how many times it was tried |
| Outbox status | `PENDING` (waiting or being retried), `DONE`, or `FAILED` (gave up after 8 tries over about an hour; shown to the manager on the Sync screen with a "Try again" button) |
| Retry | Trying a failed task again after a growing wait (30 seconds, 1 minute, 2 minutes, and so on up to an hour) |
| Idempotent | Safe to run twice: doing it again gives the same result. Outbox tasks must be, because they can run more than once |
| Sync (sheet sync) | One-way copy of orders from the database to the company's Google Sheet. The sheet never changes the database (`docs/INTEGRATIONS.md`) |
| `SYSTEM:` tab | The new tab per agent in the Google Sheet that only the system writes to (D51) |
| Notification | A message inside the portal (and later a phone alert), such as "order assigned to you". It carries the order number and county, never the customer's name, phone or address |
| Web Push / push subscription | A phone or browser alert that arrives even when the app is closed; each device registers a subscription |
| PWA | Progressive web app: the agent portal runs in the browser but can be installed on the phone's home screen like an app |

## Security and technical terms

| Term | Meaning |
|---|---|
| Session cookie | The small piece of data the browser keeps after sign-in so the server knows who you are (D30) |
| Lockout | After 10 wrong passwords an account pauses for 15 minutes (D50) |
| scrypt | The method used to scramble passwords before they are stored (D29). Plain passwords are never stored |
| Rate limit | A cap on how many requests one address may send per minute; stops abuse |
| Turnstile | Cloudflare's bot check on the shop's order form |
| `TRUST_PROXY` | A setting that tells the API how many proxies sit in front of it, so it reads the customer's real address for the rate limit. Wrong values let someone fake their address. On Render it is `2`, tested on 2026-12-15 (see `docs/DEPLOYMENT.md`) |
| E.164 | The international phone format used for storing numbers, for example `+2547...`. Numbers are converted to it when typed in |
| UTC / Africa/Nairobi | Times are stored in UTC and shown in Nairobi time (UTC+3, no daylight saving) |
| Migration | A numbered, saved change to the database layout. The database is only ever changed through migrations |
| Seed | The command that fills a fresh database with starting data (the 47 counties and the product). Safe to repeat |
| Prisma | The tool the API uses to talk to the database |
| Zod | The library that checks that incoming data has the right shape |
| e2e test | End-to-end test: runs the real API against a real local database with fake data |
| CI | Continuous integration: GitHub automatically runs lint, type checks and tests on every pull request |
| Pull request (PR) | A proposed change that is reviewed and checked before it goes into `main` |
| `UNCONFIRMED` / `UNVERIFIED` | Markers in the docs for facts nobody has confirmed with the client (UNCONFIRMED) or checked against official documentation (UNVERIFIED). Do not treat them as rules |
| `TODO(confirm)` | The same marker inside code |

## Decision and question numbers

- **D-numbers** (D21, D43, ...) are confirmed or recorded decisions in `docs/OPEN_QUESTIONS.md`.
- **Q-numbers** (Q5, Q40, ...) are open or answered questions in the same file.
- **US-numbers** (US-9, US-11, ...) are user stories in `docs/REQUIREMENTS.md`.
