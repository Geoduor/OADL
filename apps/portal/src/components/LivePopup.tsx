import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../app/auth.js';
import { useLiveNotifications } from '../app/useLiveNotifications.js';
import { api } from '../lib/api.js';
import { POPUP_MS } from '../lib/live.js';
import {
  announceNotificationsChanged,
  orderPathFor,
} from '../lib/notifications.js';
import type { NotificationRow } from '../lib/types.js';

// The live pop-up (N2): the newest alert slides in at the top for a few
// seconds. "Open" marks it read and goes to the order, like a tap on the
// Notifications page; "Dismiss" only hides it, so it stays unread in the list.
export function LivePopup() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [shown, setShown] = useState<NotificationRow | null>(null);

  const show = useCallback((row: NotificationRow) => setShown(row), []);
  useLiveNotifications(Boolean(user), show);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(null), POPUP_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  if (!user || !shown) {
    return (
      // Kept in the page so screen readers already watch it when text lands.
      <div role="status" aria-live="polite" className="sr-only" />
    );
  }

  const path = orderPathFor(user.role, shown);

  async function open(row: NotificationRow, to: string) {
    setShown(null);
    try {
      await api(`/notifications/${row.id}/read`, { method: 'POST' });
      announceNotificationsChanged();
    } catch {
      // Opening the order matters more than the read mark.
    }
    void navigate(to);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 top-16 z-30 mx-auto max-w-md rounded-2xl border-2 border-ink bg-paper p-4 shadow-lg md:right-6 md:left-auto md:top-6"
    >
      <p className="font-extrabold">{shown.title}</p>
      <p className="text-grey-600">{shown.body}</p>
      <div className="mt-3 flex items-center gap-4">
        {path && (
          <button
            type="button"
            className="primary"
            onClick={() => void open(shown, path)}
          >
            Open
          </button>
        )}
        <button type="button" className="link" onClick={() => setShown(null)}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
