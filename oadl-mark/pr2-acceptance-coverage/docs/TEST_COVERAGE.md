# Test coverage of the acceptance criteria

Source: `docs/REQUIREMENTS.md` section 5, criteria 1 to 7. Status date: 2026-12-03.

How to read the status column:
- **Covered**: an existing test proves the rule.
- **Added**: a test added in this PR. Fill in the "Break-it check" result below before merging.
- **Blocked**: cannot be tested yet because the feature is not built. Nothing was built to make it testable.
- **Partial**: some of the rule is proven, the rest is listed.

Files read to build this table: `agent-orders`, `stock`, `orders`, `auto-assign`, `outbox` and `rate-limit` e2e specs, `order-status.service.ts`, `order-transitions.ts`. Other spec files in `apps/api/test/` were not read, so this table does not claim they have nothing relevant.

| # | Criterion | Test file and test name | Status |
|---|---|---|---|
| 1 | A double-tapped "Place order" creates exactly one order | `orders.e2e-spec.ts`: "returns the first order when the same idempotency key is sent twice" (one after the other). Added: "creates exactly one order when the same request arrives twice at once" | Covered, plus Added for the simultaneous case |
| 2 | An agent calling the API for another agent's order gets 403 or 404 | `agent-orders.e2e-spec.ts`: "shows an agent only their own open orders" (GET gives 404), "keeps one agent away from another agent's order" (POST gives 404, status unchanged), "does not let another agent, or the manager, deliver the order" (404, no payment), "loses access the moment the manager reassigns the order" | Covered |
| 3 | Marking Delivered without a payment method and amount is rejected | `agent-orders.e2e-spec.ts`: "needs both a method and an amount, and nothing changes without them" (missing method, missing amount, unknown method, 0, 39.5 and -5 all give 400; status stays DISPATCHED; no payment rows) | Covered |
| 4 | After Delivered, the agent's stock drops by the ordered quantities and a stock movement row exists | `stock.e2e-spec.ts`: "deducts stock on delivery and writes the ledger row" (on hand 5 to 3, reserved 2 to 0, one DELIVERY row of -2 with order, agent and user) | Covered |
| 5 | If the Google Sheets API is down, the order still changes status, an outbox item is queued and it is retried later | `outbox.e2e-spec.ts` proves the outbox engine alone (handler mocked): retry timing, give-up after the maximum attempts, permanent errors, leases, two workers, rollback writes nothing. `OrderStatusService.change` does not enqueue anything yet (its TODO says the Sheet and SMS hooks wait for Q5, Q6 and Q17), and there is no Sheets handler | **Blocked** for the "status change queues an item" and "Sheets down" parts |
| 6 | An invalid transition (for example Delivered to Dispatched) is rejected and not saved | `agent-orders.e2e-spec.ts`: "refuses moves that belong to the manager or are not built", "can only deliver a dispatched order, and only once". Added: "refuses to move a delivered order backwards and saves nothing". Unit level: `order-transitions.spec.ts` (all 64 status pairs compared with `docs/ORDER_LIFECYCLE.md`) | Covered, plus Added |
| 7 | Auto-assign never selects an inactive agent, an agent outside the county, or an agent without enough stock | `auto-assign.e2e-spec.ts`: "skips a disabled agent", "says so when covering agents lack stock, counting stock already reserved", "leaves the order unassigned when nobody covers the county". Added: "never picks an agent from another county, even one with stock and no orders" | Covered, plus Added |

## Other rules checked while building this table

- Every `/manager/stock` handler calls `requireManager` itself (no class-level guard). Added: "refuses agents on every manager stock route" in `stock.e2e-spec.ts`.
- `docs/ORDER_LIFECYCLE.md` and `order-transitions.ts` agree on all 22 transitions (checked by the new unit spec).

## Break-it checks for the added tests

Fill in after running locally with `pnpm --filter api test:e2e`. A test only counts if it fails when the rule is broken.

| Added test | What I broke | Result |
|---|---|---|
| simultaneous double order (orders) | removed the idempotency lookup and unique-key handling | ___ |
| other-county auto-assign (auto-assign) | removed the county filter in the chooser | ___ |
| delivered order backwards (agent-orders) | let a missing transition rule fall through | ___ |
| agents on manager stock routes (stock) | removed `requireManager` from `adjust`, `returnToStore`, `movements`, one at a time | ___ |

## Not covered, and why

- Criterion 5 (see above): blocked until Q5, Q6 and Q17 are answered and the outbox is connected to `OrderStatusService.change`.
- Pricing and stock-availability rules have no unit tests (task B2). They are covered through the database only.
