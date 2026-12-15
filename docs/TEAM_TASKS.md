# Team Tasks

Status: v1, 2026-12-01. Owner: Geofry. Update the Status column in your own PR. Rules are in `CONTRIBUTING.md`.

Every task below uses work that already exists in `docs/ROADMAP.md` and does not depend on an `UNCONFIRMED` answer. Each person has four starter tasks of similar size. Hours and experience levels have not been given yet, so the split assumes equal time and skill; Geofry adjusts it after the first week.

## Sheryl (frontend)

| ID | Task | Branch | Status |
|---|---|---|---|
| F1 | Loading, empty and error states, plus an accessibility pass on the agent screens (`apps/portal/src/routes/agent/`) | `feat/portal-states-a11y` | Done (PR #72) |
| F2 | Service worker `pushsubscriptionchange` handler (`apps/portal/public/sw.js`) | `feat/push-subscription-change` | Done (PR #93) |
| F3 | Storefront speed and accessibility check on a mid-range Android phone, then fix what is in scope | `feat/storefront-speed-a11y` | Started: smaller logo file (PR #77); the phone check is not recorded |
| F4 | Facebook in-app browser test plan for the storefront (US-9) | `docs/facebook-inapp-test-plan` | Done: plan written (#79 and its follow-up); not yet run on real phones |

## Mark (backend)

| ID | Task | Branch | Status |
|---|---|---|---|
| B1 | Acceptance-criteria coverage map (`docs/REQUIREMENTS.md` §5) and tests for the gaps | `test/acceptance-coverage` | Done (PR #83) |
| B2 | Unit-test audit for state machine, pricing, assignment and stock, and tests for the gaps | `test/unit-gaps` | Done (PR #82) |
| B3 | Backup and restore rehearsal runbook, using a local database and fake data | `docs/backup-restore-runbook` | Done (PR #84) |
| B4 | `TRUST_PROXY` and client-IP behaviour: research, local tests and a staging test procedure | `test/trust-proxy` | Done (PR #81) |

## Yego (documentation)

| ID | Task | Branch | Status |
|---|---|---|---|
| D1 | Manager guide and agent guide in plain language (`docs/guides/`) | `docs/user-guides` | Todo |
| D2 | QA test scripts per role (`docs/qa/`) mapped to the acceptance criteria and user stories | `docs/qa-scripts` | Todo |
| D3 | Glossary of terms used in the code, and a refresh of the stale `README.md` status | `docs/glossary-readme` | Done (glossary PR #86, README PR #78) |
| D4 | Plain-language list of the open client questions, grouped by what each one unblocks | `docs/client-questions` | Done (PR #85) |

## Geofry

| ID | Task | Status |
|---|---|---|
| G1 | Review and merge every PR; invite the team with **Write** access; turn on branch protection for `main` | Todo |
| G2 | Production-only checks: run the real backup restore, the `TRUST_PROXY` two-phone test (done 2026-12-15 on the storefront path, value 2; portal path still to test), the Facebook in-app test order (and cancel it) (the database inbound rule was removed on 2026-12-05) | Todo |
| G3 | Client answers: Q1, Q5, Q17 (Google Sheet), Q6 (SMS), Q14 (product copy), Q32 to Q37 | Waiting on the client |
| G4 | Decide whether to add `packages/shared` (a new top-level package, `AGENTS.md` §9) | Todo |

## Not on the board yet (blocked)

- Google Sheet sync: built (Sheets G1, D58), off until the Google service account is set up (steps in `docs/INTEGRATIONS.md`) and each agent is linked to their tab. Before switching it on: one test write on staging, and telling the client (`docs/CLIENT_QUESTIONS.md` section 1). Q1 (what the delivery date column holds) is still open.
- SMS: built (ROADMAP SMS S1, D56), off until `SMS_PROVIDER` is set; going live needs the registered sender ID (Q6) and the client's approval of the wording.
- Live in-app pop-up (N2): built (ROADMAP N2); whether it works through Render's `/api/*` rewrite is not verified (staging check in `docs/DEPLOYMENT.md` 0c). If it does not, alerts still arrive through the 20-second check.
- Manager reports beyond payments, agent earnings, ratings: Q32 to Q36 are open, and several are Phase 2. (The customer tracking page and the manager's "Copy tracking link" button are built, D49.)
- App icons: built from the company logo (D44); the client has not yet approved the logo as an app icon (Q18).
- Real product copy and images: Q14.
- Content-Security-Policy: storefront sends it as Report-Only (see `docs/DEPLOYMENT.md` 0b); enforcing it and a portal policy remain.

## CI

`.github/workflows/ci.yml` (added 2026-12-03) runs on every pull request and every push to `main`: lint, typecheck and unit tests, and the API end-to-end tests against a temporary PostgreSQL 18 with fake data. **UNTESTED until it has run once on GitHub.** Keep pasting your local results in the PR as well. Once the checks have passed on a PR, Geofry can make them required in the `main` ruleset (Require status checks: `Lint, typecheck, unit tests` and `API end-to-end tests`).
