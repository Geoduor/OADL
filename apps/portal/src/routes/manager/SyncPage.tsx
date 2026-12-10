import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import { friendlyActionError, friendlyError } from '../../lib/errors.js';
import { formatNairobi } from '../../lib/format.js';
import { outboxTypeLabel } from '../../lib/outbox-text.js';
import type { OutboxRow } from '../../lib/types.js';

// Manager: background tasks (Google Sheet, SMS) that gave up after several
// tries. The order itself is never affected by a failure here; "Try again"
// puts the task back in the queue. Empty until those tasks exist.
export function SyncPage() {
  const [data, setData] = useState<{
    total: number;
    items: OutboxRow[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(
        await api<{ total: number; items: OutboxRow[] }>(
          '/manager/outbox?status=FAILED&limit=50',
        ),
      );
      setError(null);
    } catch (caught) {
      setError(friendlyError(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function retry(id: string) {
    setBusyId(id);
    try {
      await api(`/manager/outbox/${id}/retry`, { method: 'POST' });
      await load();
    } catch (caught) {
      setError(friendlyActionError(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <h1>Sync</h1>
      <p className="page-intro">
        Tasks that could not be finished after several tries. Orders are not
        affected.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="status">Loading…</p>}
      {data && data.items.length === 0 && (
        <p className="muted">Nothing has failed. All good.</p>
      )}
      {data && data.items.length > 0 && (
        <>
          <p>
            {data.total} failed
            {data.total > data.items.length
              ? ` (showing ${data.items.length})`
              : ''}
          </p>
          <ul className="list">
            {data.items.map((item) => (
              <li key={item.id} className="item">
                <strong>{outboxTypeLabel(item.type)}</strong>
                {item.order && (
                  <>
                    {' '}
                    for{' '}
                    <Link to={`/manager/orders/${item.order.id}`}>
                      {item.order.orderNo}
                    </Link>
                  </>
                )}
                <div className="muted">
                  {item.attempts} tries, started {formatNairobi(item.createdAt)}
                </div>
                {item.lastError && <div>{item.lastError}</div>}
                <div className="actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busyId === item.id}
                    onClick={() => void retry(item.id)}
                  >
                    {busyId === item.id ? 'Queuing…' : 'Try again'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
