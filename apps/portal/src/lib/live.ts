import type { NotificationRow, NotificationType } from './types.js';

// The live pop-up (N2): the API pushes each new notification over a WebSocket
// at /live. The bell's 20-second check stays as the fallback, so a connection
// that never opens (a proxy that does not pass WebSockets) costs nothing but
// speed.

// Where to connect. With VITE_API_URL the portal talks to the API directly;
// without it, through the same origin's /api path (Vite in development, the
// Render rewrite on staging, which is not yet known to pass WebSockets).
export function liveUrl(
  apiBase: string,
  page: { protocol: string; host: string },
): string {
  if (/^https?:\/\//i.test(apiBase)) {
    return `${apiBase.replace(/^http/i, 'ws').replace(/\/+$/, '')}/live`;
  }
  const scheme = page.protocol === 'https:' ? 'wss:' : 'ws:';
  const path = apiBase.startsWith('/') ? apiBase : `/${apiBase}`;
  return `${scheme}//${page.host}${path.replace(/\/+$/, '')}/live`;
}

const TYPES: readonly NotificationType[] = [
  'ORDER_PLACED',
  'ORDER_ASSIGNED',
  'ORDER_RELEASED',
  'ORDER_STATUS_CHANGED',
];

// One message from the server, or null for anything that is not a well-formed
// notification (ignored, never shown).
export function parseLiveMessage(text: string): NotificationRow | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { event, data } = value as { event?: unknown; data?: unknown };
  if (event !== 'notification' || typeof data !== 'object' || data === null) {
    return null;
  }
  const row = data as Record<string, unknown>;
  const isText = (key: string) => typeof row[key] === 'string';
  if (
    !isText('id') ||
    !isText('title') ||
    !isText('body') ||
    !isText('createdAt') ||
    !TYPES.includes(row['type'] as NotificationType) ||
    !(row['orderId'] === null || isText('orderId')) ||
    !(row['readAt'] === null || isText('readAt'))
  ) {
    return null;
  }
  return {
    id: row['id'] as string,
    type: row['type'] as NotificationType,
    title: row['title'] as string,
    body: row['body'] as string,
    orderId: row['orderId'] as string | null,
    readAt: row['readAt'] as string | null,
    createdAt: row['createdAt'] as string,
  };
}

// Wait before reconnecting: 1, 2, 4 ... seconds, at most one minute. A deploy
// on Render closes every connection, so many phones come back at once; the
// caller adds a little randomness.
// TODO(confirm): the timings are the assistant's choice, not a client rule.
export function reconnectDelay(attempt: number): number {
  return Math.min(60_000, 1000 * 2 ** Math.max(0, attempt));
}

// 1008: the server refused the session. Reconnecting would fail the same way;
// the portal's session check signs the user out on its own.
// 1013: too many open tabs for this user. Wait as for any other close.
export function shouldReconnect(code: number): boolean {
  return code !== 1008;
}

// How long a pop-up stays before it hides itself. The notification stays in
// the list either way.
// TODO(confirm): 8 seconds is the assistant's choice.
export const POPUP_MS = 8000;
