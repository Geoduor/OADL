<!-- Paste into docs/DEPLOYMENT.md under go-live item 0. Written 2026-12-03 for task B4. -->

## TRUST_PROXY and the client address

Status: the correct value on Render is **UNVERIFIED**. This section says what is documented, what is not, and how to find out on staging. The production value is not changed by this section.

### Why it matters

The API rate-limits `POST /orders` to 10 a minute per client address (`apps/api/test/rate-limit.e2e-spec.ts`). `apps/api/src/main.ts` sets Express's `trust proxy` from the `TRUST_PROXY` variable. Express reads `X-Forwarded-For` from the right: a hop count of N trusts the last N proxies and takes the address before them. Too low and every visitor shares one address (one bucket for everyone). Too high and a visitor can type their own address into the header and get a fresh bucket for every request.

### What the local tests show (Express 5.3.0, Nest test harness)

With a header of `forged, real-visitor, edge` and the connecting socket playing the proxy:

| TRUST_PROXY | Address the limiter would use |
|---|---|
| not set | the proxy itself (everyone shares one address) |
| 1 | `edge` |
| 2 | `real-visitor` (a forged first entry changes nothing) |
| 3 | `forged` (the visitor chooses their own address) |
| `true` / `false` | the API refuses to start (`parseTrustProxy` message; Express alone says `invalid IP address: true`) |

Tests: `apps/api/src/config/trust-proxy.spec.ts` and `apps/api/test/trust-proxy.e2e-spec.ts`. The header contents in those tests are an ASSUMPTION about what Render and Cloudflare send. They are not confirmed by Render's documentation.

### What is documented and what is not

- Express: how `trust proxy` counts hops and what the setting accepts is described in Express's guide for apps behind proxies (https://expressjs.com/en/guide/behind-proxies.html). **Not read when this was written:** read it and confirm the table above before merging. The table itself was produced by running Express, not from that page.
- Render: **no reference documentation was found that states what `X-Forwarded-For` or any client-IP header contains for web services**, or how many proxies sit in front of the app. Write "not documented" here unless you find it: search https://render.com/llms.txt and the docs for `X-Forwarded-For` and `True-Client-IP`.
- Third-party sources only (not authoritative, check before use):
  - Render's article on DDoS handling (https://render.com/articles/how-render-handles-ddos-attacks) says requests pass through Cloudflare and Render's load balancers, and its FAQ example sets `trust proxy` to 1.
  - A Render community thread (https://community.render.com/t/accessing-client-ips-in-a-node-express-app/36282) reports that Render appends to a client-supplied `X-Forwarded-For` instead of replacing it, and points to a `True-Client-IP` header.
  - A GitHub issue in another project (https://github.com/FullmetalBober/Indexterity/issues/574) reports the order `client, Cloudflare edge` on Render and argues for reading a dedicated header.
- The portal's `/api` rewrite may add or change hops. Not documented in what was found. Test both paths.

Candidate values from this evidence: 2 (if one Render hop and one Cloudflare hop each append once). Nothing here proves it.

### Two-phone test on staging (Geofry, task G2)

Do this on **staging**, not production. `docs/team/MARK.md` says staging; `docs/TEAM_TASKS.md` G2 lists this test under production-only checks. Please decide which is right. On production a wrong value could rate-limit real customers for a minute while you test.

Needs: two phones on DIFFERENT networks in the same city (for example one on mobile data, one on Wi-Fi), both able to run `curl` (for example Termux on Android), staging with rate limiting ON, and staging's URL. No order is created: the requests send an empty JSON body, which is rejected with 400 before anything is saved (the rate limit runs before validation, as `rate-limit.e2e-spec.ts` relies on). No secrets are needed.

For each candidate value N (start with 1, then 2): set `TRUST_PROXY=N` on staging, redeploy, wait until it is live, then:

1. **Shared-bucket test.** Phone A sends 11 requests within a minute:
   ```bash
   for i in $(seq 1 11); do curl -s -o /dev/null -w "%{http_code} " -X POST "$STAGING_URL/orders" -H 'Content-Type: application/json' -d '{}'; done; echo
   ```
   Expected output ends in `429` (ten `400`s, then `429`). Within the same minute, phone B sends ONE request with the same command pattern (a single `curl`).
   - B gets `400`: phone B has its own bucket. Good.
   - B gets `429`: A and B share a bucket, so the value is too low.
2. **Forgery test.** Wait one minute. On phone A send 15 requests, each with a different made-up header:
   ```bash
   for i in $(seq 1 15); do curl -s -o /dev/null -w "%{http_code} " -X POST "$STAGING_URL/orders" -H 'Content-Type: application/json' -H "X-Forwarded-For: 198.51.100.$i" -d '{}'; done; echo
   ```
   - `429` appears: the forged header did not give a fresh bucket. Good.
   - Only `400`s: a visitor can dodge the limit, so the value is too high.
3. Repeat step 1 three times. Cloudflare may serve both phones from different edge addresses, which can make a too-low value pass once by luck.

Pick the N where step 1 shows separate buckets every time and step 2 shows `429`. Repeat the test through the portal's `/api` path. Write the result, the date, and which URLs were tested here. If no value passes, do not guess: the fix may be to read a dedicated header, which needs a code change and Geofry's decision.
