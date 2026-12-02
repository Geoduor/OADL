import { copy } from './copy';

// The secret in a tracking link: 22 URL-safe characters (API: tracking-token.ts).
const TOKEN = /^[A-Za-z0-9_-]{22}$/;

export function isTrackingToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN.test(value);
}

// Customer-facing sentence for an order status. Unknown or future statuses get
// a neutral line instead of the raw code.
export function statusMessage(status: string): string {
  const messages: Record<string, string> = copy.trackStatuses;
  return messages[status] ?? copy.trackStatusUnknown;
}

// The address of the tracking page. Only a validated token is ever put in it.
export function trackingPath(token: string): string {
  return `/track/${token}`;
}
