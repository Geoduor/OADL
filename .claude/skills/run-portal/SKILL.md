---
name: run-portal
description: Run, start, launch, drive, click through or screenshot the OADL portal (manager and agent screens) in a real browser, with the API behind it. Use to see a portal or API change working in the app, check a page, a form, an error message or a phone-width layout, sign in as the manager or an agent, or take screenshots of /manager/... and /agent/... pages.
---

# Run the OADL portal (with the API)

The portal (`apps/portal`, Vite, http://localhost:5173) proxies `/api` to the
API (`apps/api`, NestJS, http://localhost:3000), so both must run. The agent
path is: throwaway sign-in users in the **local** database ->
two dev servers in the background -> `driver.mjs`, which reads one command
per line from stdin and drives your installed Chrome headless through
`playwright-core`. playwright-core is installed **outside the repo** (no
project dependency, by the owner's choice). Paths are from the repo root.
Verified on Windows 10 with Git Bash, Node, pnpm, local Postgres 18 and
Chrome, on 2026-12-09.

## Prerequisites

- `apps/api/.env` points `DATABASE_URL` at a local Postgres (`localhost`), as
  in the README. The test-user script refuses any other host.
- Google Chrome installed (Edge works too: `PW_CHANNEL=msedge`).
- A run folder outside the repo, with playwright-core in it (one-off, ~40 s):

```bash
RUN_DIR="$(node -p "require('os').tmpdir().split(require('path').sep).join('/')")/oadl-run-portal"
mkdir -p "$RUN_DIR"
npm install --prefix "$RUN_DIR/pw" --no-audit --no-fund --no-save playwright-core@1.65.2
```

Set `RUN_DIR` the same way in every shell below (each Bash call is a new shell).

## Setup: database up to date, test users

```bash
cd apps/api && pnpm exec prisma migrate status    # "Database schema is up to date!"?
pnpm exec prisma migrate deploy                   # only if it lists unapplied migrations
pnpm prisma:generate                              # after any pull that touched schema.prisma
cd ../.. && pnpm --filter api ui-test-users setup "$RUN_DIR/creds.json"
```

`ui-test-users setup` creates "UI Check Manager" (+254799990001) and approved
agents "UI Check Agent One" / "Two" (+254799990002/3, first county by code),
all with one random password, written only to `$RUN_DIR/creds.json`. It takes
~30 s or more (scrypt). It refuses if they already exist: run `cleanup` first.

## Run (agent path)

1. Start both servers, each as its **own background command**
   (`run_in_background`), logging into the run folder:

```bash
pnpm dev:api > "$RUN_DIR/api.log" 2>&1
pnpm dev:portal > "$RUN_DIR/portal.log" 2>&1
```

2. Wait until both answer. The API builds in watch mode first: about a
   minute normally, but up to ~4 min on a 4 GB machine under memory pressure
   (seen 2026-12-09), so give the command a 10-minute tool timeout:

```bash
timeout 540 bash -c 'until curl -sf http://localhost:3000/health >/dev/null && curl -sf http://localhost:5173 >/dev/null; do sleep 2; done' && echo up
```

3. Drive it. Example, the manager Agents screen's sheet-tab editor:

```bash
node .claude/skills/run-portal/driver.mjs "$RUN_DIR" <<'EOF'
login
nav /manager/agents
text li.item:has-text("UI Check Agent One")
click li.item:has-text("UI Check Agent One") >> role=button[name="Sheet tab"]
fill li.item:has-text("UI Check Agent One") >> input := abc
click li.item:has-text("UI Check Agent One") >> role=button[name="Save tab"]
text li.item:has-text("UI Check Agent One") p.error
attr li.item:has-text("UI Check Agent One") >> input := aria-invalid
fill li.item:has-text("UI Check Agent One") >> input := 1001
click li.item:has-text("UI Check Agent One") >> role=button[name="Save tab"]
wait li.item:has-text("UI Check Agent One") >> text=Sheet tab 1001
shot 02-tab-saved
click li.item:has-text("UI Check Agent One") >> role=button[name="Sheet tab"]
fill li.item:has-text("UI Check Agent One") >> input :=
click li.item:has-text("UI Check Agent One") >> role=button[name="Save tab"]
wait li.item:has-text("UI Check Agent One") >> text=No sheet tab
viewport 390 844
shot 03-phone
login agent
text main strong
shot 04-agent-home
errors
EOF
```

Commands (selectors are Playwright selectors and may contain spaces):

| Command | Does |
|---|---|
| `login` / `login agent` | signs in as the test manager / Agent One, waits for the page's data |
| `nav PATH` | opens `http://localhost:5173` + PATH, waits for the data |
| `wait SEL`, `click SEL` | wait until visible; click (10 s timeout) |
| `fill SEL := VALUE` | replaces the value (React-safe); `fill SEL :=` clears it |
| `text SEL`, `count SEL`, `attr SEL := NAME` | print innerText of each match, match count, an attribute |
| `viewport W H` | resize (390 844 is a phone) |
| `shot NAME` | full-page PNG at `$RUN_DIR/shots/NAME.png`; **open it and look** |
| `errors` | console and page errors so far |

It prints each command and its output, and stops at the first failure
(exit 1) after saving `$RUN_DIR/shots/failure.png`.

4. Stop. Stopping the background `pnpm` commands leaves the Node servers
   holding the ports, so stop the listeners themselves (PowerShell; it only
   touches processes started from this repo's `apps/api` or `apps/portal`):

```powershell
Get-NetTCPConnection -LocalPort 3000,5173 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $p = $_.OwningProcess; $c = (Get-CimInstance Win32_Process -Filter "ProcessId=$p").CommandLine; if ($c -match 'OADL\\apps\\(api|portal)') { Stop-Process -Id $p -Force -Confirm:$false; "stopped $p" } else { "port $($_.LocalPort) is not ours: left alone" } }
```

5. Remove the test users: `pnpm --filter api ui-test-users cleanup`.
   It refuses if a test agent has orders, history, payments or stock moves.

## Run (human path)

`pnpm dev:api` and `pnpm dev:portal` in two terminals, open
http://localhost:5173, sign in. Ctrl-C stops each.

## Test

`pnpm --filter portal typecheck`, `pnpm --filter portal lint`,
`pnpm --filter portal test` (Vitest). Unit tests do not replace a look at the
running page.

## Gotchas

- **Stale Prisma client after a pull.** `src/generated/prisma` is not
  committed. If `schema.prisma` changed (e.g. `Agent.onDuty`), `dev:api`
  prints `TS2339: Property 'onDuty' does not exist` and keeps waiting, and
  `/health` never answers, so the wait loop just times out. Read
  `$RUN_DIR/api.log`, then `migrate deploy` + `prisma:generate`; the watcher
  rebuilds and starts by itself.
- **The first page load after Vite starts takes well over 10 s** (dependency
  pre-bundling). The driver allows 90 s for navigation; don't lower it.
- **"Network idle" is not "loaded".** Pages ask for data only after
  `/api/auth/me` answers, so a screenshot right after load shows
  "Loading…". `login`/`nav` wait for every "Loading…" to disappear; after a
  click that loads more, use `wait` on the content you expect.
- **Errors**: page-level errors are `section > p.error`; an editor's error
  (counties, sheet tab) is a `p.error` inside that agent's `li.item`.
- **Expected console noise**: two or more `401 (Unauthorized)` from
  `/api/auth/me` before sign-in, and the `409` of any refused save you
  provoked. Anything else in `errors` is worth reading.
- **Full-page shots** draw the fixed manager sidebar part-way down the page.
  It's how the capture works, not a layout bug.
- **Screenshots show your local data**, including other agents' names and
  phones. Keep them out of commits, PRs and chats (AGENTS.md section 6).
- Login needs no captcha; the storefront's order form does (not covered here).

## Troubleshooting

| Symptom | Fix |
|---|---|
| Wait loop exits 124, `/health` gives `000` | `api.log` shows TS errors: regenerate the client (see Gotchas). Shows only `Starting compilation...`: still building on a slow machine; run the wait again |
| `Test users already exist` | `pnpm --filter api ui-test-users cleanup`, then setup |
| `Refused: <host> is not a local database` | `DATABASE_URL` is not localhost; this skill is for local only |
