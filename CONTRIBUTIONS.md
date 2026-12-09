# Contributions

An honest record of who did what on OADL, as of 2026-12-07. The numbers come from `git log` and the pull requests on GitHub, not from memory. Each member should read their own section and correct it before it is relied on.

## How the work was organised

- OADL is a real system for a real client (Opembe Aura Distributors Limited). Geofry owns the repository and talks to the client; everyone else works on branches and opens pull requests that Geofry reviews and merges (`CONTRIBUTING.md`).
- `main` is protected: a change needs a pull request and both CI checks (lint, typecheck, unit tests; API end-to-end tests) to pass before it can be merged.
- Tasks were split in `docs/TEAM_TASKS.md`: Sheryl frontend, Mark backend tests and checks, Yego documentation.

## Use of AI

Most of the application code in this repository was written by **Claude Code** (an AI coding assistant) working in Geofry's repository, under his direction. In `git log` those commits appear with the author "Claude" (about 99 of the roughly 220 commits on `main`, many of them in larger changes) and carry a `Co-Authored-By: Claude` line. Pull requests were opened from Geofry's GitHub account.

What that means in practice:

- The AI wrote code, tests and documentation, and checked third-party facts against official documentation (the sources are linked in the docs and pull requests).
- A human did the parts the AI cannot: decided what to build, talked to the client and recorded the answers, ran lint, typecheck and the end-to-end tests on a real local database, reviewed and merged every pull request, deployed to Render, set up the domain and Cloudflare, and tested on real phones.
- The AI could not run the API tests in its own sandbox, so the API end-to-end results in pull requests are Geofry's local runs and GitHub CI, not the AI's claims.

## Geofry Oduor (owner, GitHub `Geoduor`)

- Product owner and client contact: asked the client's questions, recorded answers and decisions in `docs/OPEN_QUESTIONS.md`.
- Directed the AI and reviewed all of its work; reviewed and merged all 77 pull requests (every PR was opened from this account).
- Wrote or committed by hand the early API foundation: pnpm workspace, NestJS scaffold, Prisma setup, the first migrations, product endpoints and the PROSTGUARD seed (16 commits under his own name).
- Infrastructure and operations: Render services and database, domain `oadl.co.ke`, Cloudflare DNS and Turnstile, branch protection, closing the database to the internet, release checks on real phones.
- Security review follow-up: applied the dependency, header, lockout and database changes and ran the checks locally.
- Reviewed teammates' branches before merging and kept the task board.

## Sheryl (frontend, GitHub `Sheryl002`)

Task board items F1 and F3.

- **F1 (merged, PR #72):** friendly error messages and a retry button on every agent screen (home, orders, order page, history, stock), plus focus, tap-size and contrast fixes for the agent screens. Six commits.
- **F3 (merged, PR #77):** reduced the storefront logo from 35 KB to 9.7 KB after a Lighthouse finding; visually checked against the original.
- Not yet started: F2 (push subscription change handler) and F4 (Facebook in-app browser test plan).

## Mark (backend, GitHub `evance-coder`)

Task board items B1 to B4.

- Wrote proposals for all four tasks in a folder on branch `oadl-mark`: state machine unit tests (reported as run, 32 tests passing, with deliberate-break checks), a list of acceptance-criteria gaps with four end-to-end test snippets, a backup and restore runbook, and a `TRUST_PROXY` parser with tests.
- **None of this is merged yet.** The branch is one upload commit and has not been turned into separate pull requests. The end-to-end snippets were not run, and the `main.ts` change needs Geofry's approval first.
- His written questions to Geofry found real stale text in the docs and code comments, which was then fixed (PR #75).

## Yego (documentation, GitHub: to be added)

Task board items D1 to D4 (user guides, QA scripts, glossary, client question list).

- No commits or pull requests from this member are in the repository as of the date above. On 2026-12-07 she told Geofry she is away, so the team is working as three: Geofry, Sheryl and Mark.
- Her four documentation tasks are not done. The README refresh part of D3 was done in PR #78 by Geofry with Claude Code; the user guides, QA scripts, glossary and client question list remain open.
- If Yego did work outside Git, she should add it here in her own words.

## What is not claimed

- Google Sheet sync and customer SMS are built but switched off until their credentials are set (see `README.md`).
- The test counts and deployment are real, but the live site still runs with staging-grade settings and test Turnstile keys until the go-live checklist in `docs/DEPLOYMENT.md` is finished.
