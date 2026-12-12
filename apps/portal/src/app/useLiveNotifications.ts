import { useEffect, useRef } from 'react';
import { apiBase } from '../lib/api.js';
import {
  liveUrl,
  parseLiveMessage,
  reconnectDelay,
  shouldReconnect,
} from '../lib/live.js';
import { announceNotificationsChanged } from '../lib/notifications.js';
import type { NotificationRow } from '../lib/types.js';

// Keeps one WebSocket open while the user is signed in and calls onNotification
// for each new alert (N2). It reconnects with a growing wait, and at once when
// the tab comes back into view. A connection that fails is never shown to the
// user: the bell's own check carries on regardless.
export function useLiveNotifications(
  enabled: boolean,
  onNotification: (row: NotificationRow) => void,
): void {
  const handler = useRef(onNotification);
  handler.current = onNotification;

  useEffect(() => {
    if (!enabled || typeof WebSocket === 'undefined') {
      return;
    }
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let attempt = 0;
    let stopped = false;

    const connect = () => {
      window.clearTimeout(timer);
      timer = undefined;
      if (stopped || socket) return;
      const current = new WebSocket(liveUrl(apiBase, window.location));
      socket = current;
      current.onopen = () => {
        attempt = 0;
        // Catch up on anything that arrived while disconnected.
        announceNotificationsChanged();
      };
      current.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        const row = parseLiveMessage(event.data);
        if (row) {
          announceNotificationsChanged();
          handler.current(row);
        }
      };
      current.onclose = (event) => {
        if (socket === current) socket = null;
        if (stopped || !shouldReconnect(event.code)) return;
        const wait = reconnectDelay(attempt) * (0.75 + Math.random() * 0.5);
        attempt += 1;
        timer = window.setTimeout(connect, wait);
      };
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible' && !socket) {
        attempt = 0;
        connect();
      }
    };

    connect();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      socket?.close(1000);
      socket = null;
    };
  }, [enabled]);
}
