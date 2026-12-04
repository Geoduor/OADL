# Change to `apps/api/src/main.ts` (needs Geofry's OK first, see README)

Add the import at the top, next to the other imports:

```ts
import { parseTrustProxy } from './config/trust-proxy.js';
```

Replace the existing block

```ts
  const trustProxy = process.env['TRUST_PROXY'];
  if (trustProxy) {
    app.set(
      'trust proxy',
      /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy,
    );
  }
```

with

```ts
  const trustProxy = parseTrustProxy(process.env['TRUST_PROXY']);
  if (trustProxy !== undefined) {
    app.set('trust proxy', trustProxy);
  }
```

Keep the existing comment above it (it still says the Render value is UNVERIFIED).

Behaviour changes, all deliberate and small:
- `TRUST_PROXY=true` / `false` now stops startup with a clear message. Before, Express stopped it with `invalid IP address: true` (checked on Express 5.3.0).
- Leading and trailing spaces are ignored (` 2 ` is now 2).
- Unset, empty and `0`-style values behave exactly as before.
- The production value is NOT changed by this PR.
