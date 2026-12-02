# Yego: documentation brief

Read first, in this order: `CONTRIBUTING.md`, `AGENTS.md`, `docs/OPEN_QUESTIONS.md`. Then read every other file in `docs/` at least once. You will know the project better than anyone by the end.

## What OADL is

A Kenyan company sells herbal medicines nationwide through 7 to 10 field agents. Customers order on a storefront (payment on delivery). The manager confirms each order by phone and assigns it to an agent. Agents use a phone app to mark orders dispatched, delivered (with the payment recorded), unresponsive or rescheduled. The database is the source of truth, and changes are meant to be pushed one way into the company's Google Sheet (not built yet).

## What you own

`docs/` and the guides and test scripts described below, plus `README.md` and `CONTRIBUTING.md` wording. You may open PRs that change only documentation.

## Documentation rules

- **Document only what exists.** `docs/ROADMAP.md` says what is built and what is not. Do not describe unbuilt features (Google Sheet sync, SMS, live pop-up, customer tracking) as if they work. A guide may list them under "Not available yet".
- **`docs/OPEN_QUESTIONS.md` is the register of what is confirmed.** You may fix typos and formatting there. You may not move a question to "answered" or add a decision. Only Geofry does, after the client or he confirms.
- If a doc and the code disagree, **do not pick one**. Write it down for Geofry in the PR description.
- Mark anything unconfirmed with `UNCONFIRMED` or `UNVERIFIED`. Do not state facts about Google, Render, Cloudflare, Facebook or M-Pesa that you have not checked on the official page; link the page.
- No real customer names, phones or addresses, and no screenshots of real data. No secrets or `.env` values in any doc.
- To test the app yourself you need it running locally (see `README.md`). Ask Geofry or Mark for help getting a local manager and agents with fake names and numbers.

## Your tasks

### D1: Manager guide and agent guide
Deliverables: `docs/guides/MANAGER_GUIDE.md` and `docs/guides/AGENT_GUIDE.md`.
- Plain language for people who are not technical. Short steps in the order a person does them.
- Manager: sign in, approve or reject an agent and set counties, see and confirm new orders, assign (manual and auto-assign), handle unresponsive and rescheduled orders, cancel with a reason, create an order for a customer, copy order details for WhatsApp, give stock to an agent and record returns, see payments by agent, read notifications.
- Agent: register and wait for approval, turn on phone alerts (and what an iPhone needs), see my orders, mark dispatched, delivered (cash or M-Pesa and amount), unresponsive and rescheduled, see my stock, Home and History.
- Write each step only after you have done it in the running portal. If a button works differently from what you wrote, the guide is wrong.
- Language: English for now. **TODO(confirm): ask Geofry whether the agents need a Swahili version.** Storefront English-only is decision D39; there is no decision yet for staff guides.
- Done when: Geofry (or an agent) can follow each guide without asking you anything.

### D2: QA test scripts per role
Deliverables: `docs/qa/MANAGER_TESTS.md`, `docs/qa/AGENT_TESTS.md`, `docs/qa/CUSTOMER_TESTS.md`.
- Each test: an ID, what to do, what you should see, and the requirement it checks (a user story such as US-9 or US-37, or an acceptance criterion from `docs/REQUIREMENTS.md` §5).
- Include the negative cases the requirements ask for: double-tapped Place order creates one order; an agent cannot see another agent's order; Delivered is rejected without a payment method and amount; invalid status moves are refused; auto-assign skips inactive agents, agents outside the county and agents without stock.
- Use fake data only, on a local copy. Never run these on the live sites.
- Done when: each script has been run once by you on a local copy, with a pass or fail result per test.

### D3: Glossary and a refresh of the stale `README.md`
- `docs/GLOSSARY.md`: every term the code and docs use (order statuses such as PLACED, CONFIRMED, ASSIGNED, DISPATCHED, DELIVERED, UNRESPONSIVE, RESCHEDULED, CANCELLED; stock movement types; roles; "outbox"; "idempotency key"; "county coverage"). Take the meaning from `docs/ORDER_LIFECYCLE.md`, `docs/DATA_MODEL.md` and the code (for example `apps/api/src/orders/order-transitions.ts`), not from memory. Where the code and docs differ, report it.
- `README.md` still says "Phase 0 (foundations) in progress ... no OADL features are built yet". That is out of date. Update the status paragraph from `docs/ROADMAP.md`, and check every command and every external value in the README against the current source (for example the Cloudflare test-secret page). Do not change the stack decisions.

### D4: Client question list
Deliverable: `docs/CLIENT_QUESTIONS.md`.
- Take every open item from `docs/OPEN_QUESTIONS.md` (Q1 to Q37 that are not answered) and rewrite it for a non-technical business owner: one plain question, a simple example, what we will build once it is answered, and what is blocked until then.
- Group by what each answer unblocks (Google Sheet sync, SMS, storefront wording, agents and stock, customer features).
- Put the questions that block the most work first.
- Geofry sends the list to the client. You do not contact the client.

## When you finish a task

Tick it in `docs/TEAM_TASKS.md` in the same PR and open the PR using the template. Ask Geofry when anything is unclear.
