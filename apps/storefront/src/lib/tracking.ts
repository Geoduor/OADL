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

// The four steps shown on the tracking page, in order. A status off this path
// (unresponsive, rescheduled, cancelled) shows its sentence only.
export const TRACKING_STEPS = [
  'PLACED',
  'CONFIRMED',
  'DISPATCHED',
  'DELIVERED',
] as const;

// How far along the four steps an order is (0 to 3), or null when its status
// is not on the path. ASSIGNED is still "confirmed" to the customer.
export function trackingStep(status: string): number | null {
  if (status === 'ASSIGNED') return 1;
  const index = (TRACKING_STEPS as readonly string[]).indexOf(status);
  return index === -1 ? null : index;
}

// The address of the tracking page. Only a validated token is ever put in it.
export function trackingPath(token: string): string {
  return `/track/${token}`;
}
