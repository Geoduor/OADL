# What Mark commits, in order

One concern per PR (CONTRIBUTING.md rule 5). Before each PR run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and for API changes `pnpm --filter api test:e2e`, and paste the results in the PR.

| PR | Branch | Task | Files | Status of the code |
|---|---|---|---|---|
| 1 | `test/unit-gaps` | B2 (state machine part) | `apps/api/src/orders/order-transitions.spec.ts` | Run: 32 tests pass; 8 of 8 deliberate breaks of `order-transitions.ts` made it fail |
| 2 | `test/acceptance-coverage` | B1 | `docs/TEST_COVERAGE.md` and the four tests in `e2e-additions.md` | Tests NOT run (no repo here). Run them and fill in the break-it table |
| 3 | `docs/backup-restore-runbook` | B3 | `docs/BACKUP_RESTORE_RUNBOOK.md` | Dump, restore and compare steps run on PostgreSQL 16.15 with generic fake tables. Step A3 and the Render version are not verified |
| 4 | `test/trust-proxy` | B4 | `apps/api/src/config/trust-proxy.ts`, `trust-proxy.spec.ts`, `apps/api/test/trust-proxy.e2e-spec.ts`, the `main.ts` change in `main.ts.patch.md`, and the section in `docs/DEPLOYMENT_TRUST_PROXY_SECTION.md` | 23 tests pass on Nest 11 and Express 5.3.0; Nest 12 not tried. **Wait for Geofry's OK on the `main.ts` change first** |

Also tick or update the Status column in `docs/TEAM_TASKS.md` in each PR. Mark B1 to B4 "In progress" until the checks above are filled in; do not mark Done early.

## Ask Geofry (put these in the PR descriptions)

1. `main.ts`: extract the `TRUST_PROXY` parsing into `parseTrustProxy()` (PR 4)? `TRUST_PROXY=true` currently stops startup.
2. Brief and board disagree: MARK.md says test `TRUST_PROXY` on staging, TEAM_TASKS G2 lists it as production-only.
3. `order-status.service.ts` has a TODO saying auto-assign (D8) is not built and manual assignment does not check county coverage, but auto-assign exists and is tested. Is the comment stale?
4. `docs/ORDER_LIFECYCLE.md` "Open points" says side effects and stock are not built and that manual assignment does not check stock, but the same file and the code say the stock check and deduction are built. The header comment of `order-transitions.ts` also says the stock deduction is not built. Stale text to fix (not changed here: doc and code disagree, so Geofry decides).
5. Criterion 5 stays blocked until Q5, Q6, Q17 are answered and the outbox is wired into `OrderStatusService.change`.

## Not done, and why

- Unit tests for the assignment chooser, pricing, and stock availability (rest of B2): I have not seen `choose-agent`, the pricing code or `stock-math.ts`. `StockService.shortfalls` needs a database client, so it is only testable through the database unless `stock-math.ts` is tested directly (send me that file). `todayInNairobi()` is not exported; report it, do not refactor.
- A rate-limiter e2e test that proves the limiter keys on the address chosen by `TRUST_PROXY`: I have not seen the limiter's configuration.
