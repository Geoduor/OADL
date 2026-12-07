// Reads the TRUST_PROXY environment variable for Express's "trust proxy"
// setting (https://expressjs.com/en/guide/behind-proxies.html).
//
// Accepted: a hop count ("1", "2", ...), or a keyword or comma-separated
// address list that Express understands ("loopback", "uniquelocal",
// "10.0.0.0/8"). Not set or empty means "do not trust any proxy".
//
// "true" and "false" are rejected on purpose. Express would throw its own
// "invalid IP address: true" at startup when given those as text, and "true"
// would be unsafe anyway: it trusts every entry in X-Forwarded-For, so a
// visitor could choose their own rate-limit bucket by forging the header.
//
// TODO(confirm): the right value on Render is UNVERIFIED (docs/DEPLOYMENT.md,
// go-live item 0). This function does not choose a value; it only reads one.
export function parseTrustProxy(
  raw: string | undefined,
): number | string | undefined {
  const value = raw?.trim();
  if (!value) {
    return undefined;
  }
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  if (/^(true|false)$/i.test(value)) {
    throw new Error(
      `TRUST_PROXY=${value} is not allowed. Use a hop count such as 1 or 2, or an Express address keyword such as loopback.`,
    );
  }
  return value;
}
