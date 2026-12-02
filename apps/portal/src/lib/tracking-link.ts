// The customer's tracking link, for the manager to paste to a customer who
// ordered by phone (D49). Returns null when the storefront address is not set
// or the order has no token (orders made before tracking existed), so the
// button is hidden instead of copying a broken link. The token is checked
// against the same 22-character URL-safe format the API makes.
const TOKEN = /^[A-Za-z0-9_-]{22}$/;

export function trackingLink(
  storefrontUrl: string | undefined,
  token: string | null,
): string | null {
  const base = (storefrontUrl ?? '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+$/.test(base)) return null;
  if (token === null || !TOKEN.test(token)) return null;
  return `${base}/track/${token}`;
}
