# Test coverage of the acceptance criteria

Source: `docs/REQUIREMENTS.md` section 5, criteria 1 to 7. Status date: 2026-12-06. Test files are in `apps/api/test/` (end-to-end, need the local database) and `apps/api/src/**/*.spec.ts` (unit).

How to read the status column:
- **Covered**: an existing test proves the rule.
- **Added**: a test added by this PR (task B1). Its break-it check is in the table below.
- **Blocked**: cannot be tested yet because the feature is not built. Nothing was built to make it testable.

| # | Criterion | Test file and test name | Status |
|---|---|---|---|
| 1 | A double-tapped "Place order" creates exactly one order | `orders.e2e-spec.ts`: "returns the first order when the same idempotency key is sent twice" (one after the other, over HTTP; the controller finds the existing order first). Added: "creates exactly one order when the same submit runs many times at once" (10 calls in the same tick, so the unique key has to catch the late ones) | Covered, plus Added |
| 2 | An agent calling the API for another agent's order gets 403 or 404 | `agent-orders.e2e-spec.ts`: "shows an agent only their own open orders" (GET gives 404), "keeps one agent away from another agent's order" (POST gives 404, status unchanged), "does not let another agent, or the manager, deliver the order" (404, no payment), "loses access the moment the manager reassigns the order" | Covered |
| 3 | Marking Delivered without a payment method and amount is rejected | `agent-orders.e2e-spec.ts`: "needs both a method and an amount, and nothing changes without them" (missing method, missing amount, unknown method, 0, 39.5 and -5 all give 400; status stays DISPATCHED; no payment rows) | Covered |
| 4 | After Delivered, the agent's stock drops by the ordered quantities and a stock movement row exists | `stock.e2e-spec.ts`: "deducts stock on delivery and writes the ledger row" (on hand 5 to 3, reserved 2 to 0, one DELIVERY row of -2 with order, agent and user) | Covered |
| 5 | If the Google Sheets API is down, the order still changes status, an outbox item is queued and it is retried later | `outbox.e2e-spec.ts` proves the outbox engine alone, with the handler mocked: "retries a failed item later, not before, and then succeeds", "gives up after the maximum number of attempts", permanent errors, leases, two workers, and "writes nothing when the order change is rolled back". Added (SMS, D56): `order-status-sms.e2e-spec.ts` drives `OrdersService.create` and `OrderStatusService.change` and checks the outbox rows: "queues the "order received" SMS with a storefront order", "queues the agent SMS on assignment, naming the agent", "queues a new agent SMS when the manager moves the order to another agent", "queues the customer SMS on dispatch and on delivery", "queues the payload only, never the customer details", "queues nothing for moves that have no SMS", "queues nothing when the change is refused", "queues nothing while SMS is not configured". Sending a queued SMS: `sms.e2e-spec.ts`. Sheets down, added 2026-12-09 (D58): `sheet-sync.e2e-spec.ts` "criterion 5: with Sheets down the order still changes, and the item is retried later" (an in-memory sheet stands in for Google: the status change succeeds, the item stays pending with its error, and the next run writes the row) | Added |
| 6 | An invalid transition (for example Delivered to Dispatched) is rejected and not saved | `agent-orders.e2e-spec.ts`: "refuses moves that belong to the manager or are not built", "can only deliver a dispatched order, and only once". Added: "refuses to move a delivered order backwards and saves nothing". Unit level: `order-transitions.spec.ts` and `order-transitions.doc-parity.spec.ts` (the second compares all 64 status pairs with `docs/ORDER_LIFECYCLE.md`; it comes with the `test/unit-gaps` PR) | Covered, plus Added |
| 7 | Auto-assign never selects an inactive agent, an agent outside the county, or an agent without enough stock | `auto-assign.e2e-spec.ts`: "skips a disabled agent", "says so when covering agents lack stock, counting stock already reserved", "leaves the order unassigned when nobody covers the county". Added: "never picks an agent from another county, even one with stock and no orders". Unit level: `choose-agent.spec.ts` | Covered, plus Added |

## Other rule checked while building this table

Every `/manager/stock` handler calls `requireManager` itself (there is no class-level guard), and the existing test only tried two of them as an agent. Added to `stock.e2e-spec.ts`: "refuses agents on every manager stock route" (return, adjust and movements).

## Break-it checks for the added tests

Each check was done on 2026-12-06 against a local PostgreSQL, one change at a time, and the change was undone afterwards. A test only counts if it fails when the rule is broken.

| Added test | What I broke | Result |
|---|---|---|
| many submits at once (`orders`) | `OrdersService.create`: stopped returning the existing order after a unique-key violation (`if (winner)` made always false) | Failed 5 runs out of 5. With the code unchanged it passed 3 runs out of 3 |
| other-county auto-assign (`auto-assign`) | `AutoAssignService`: removed the `counties: { some: { countyId } }` filter | The new test failed (and 4 other tests in the file) |
| delivered order backwards (`agent-orders`) | (a) added a `DELIVERED` to `DISPATCHED` rule in `order-transitions.ts`; (b) made `OrderStatusService.change` skip its "no rule" check | Failed in both cases |
| agents on manager stock routes (`stock`) | removed `requireManager(user)` from `movements`, then `returnToStore`, then `adjust` | Failed each time |
| status change queues SMS (`order-status-sms`, 2026-12-09) | (a) removed the `ORDER_DISPATCHED` enqueue from `OrderStatusService.change`; (b) removed the "SMS not configured" check from `SmsService.enqueue` | (a) "dispatch and delivery" failed; (b) "while SMS is not configured" failed. The "never the customer details" test passed under (a) because an empty queue holds no details; it now first requires exactly one queued item |
| sheet sync (`sheet-sync`, `sheet-writer`, 2026-12-09) | (a) never passed the previous agent to the queue; (b) removed the "order came back to this agent" guard in the handler; (c) removed the "sync not configured" check from `SheetsService.enqueue`; (d) made the writer ignore the Order ID it found (always add) | (a) both REASSIGNED tests failed; (b) passed at first, because the same item rewrites the row straight after, so the test now also checks the row is never written as REASSIGNED, and then failed; (c) "while the sync is not configured" failed; (d) "updates it in place" and "idempotent" failed |

Note on criterion 1: with HTTP requests alone (`supertest`) the late requests nearly always arrive after the first order is saved, so removing the unique-key handling did not make an HTTP version of the test fail reliably (1 run in 5, then 0 in 6). The added test therefore calls `OrdersService.create` directly, so every call starts before any order exists.

## Not covered, and why

- Criterion 5 is covered with an in-memory sheet. A call to the real Google Sheets API is not tested automatically (it needs the service account); do one test order on staging.
- Pricing has no unit test: `OrdersService.priceLines` is private and reads the database. It is covered through the database in `orders.e2e-spec.ts` and `manager-create-order.e2e-spec.ts` (see the `test/unit-gaps` PR for the full audit of the four business rules).
