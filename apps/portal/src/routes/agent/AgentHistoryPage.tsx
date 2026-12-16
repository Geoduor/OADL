import { Link } from 'react-router';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { friendlyError } from '../../lib/errors.js';
import { formatKes, formatNairobi } from '../../lib/format.js';
import type { AgentHistory, HistoryRange } from '../../lib/types.js';

const RANGES: { value: HistoryRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: 'all', label: 'All' },
];

// Agent: orders I delivered. No customer details: a delivered order leaves
// the agent's view (D27).
export function AgentHistoryPage() {
  const [range, setRange] = useState<HistoryRange>('week');
  const [data, setData] = useState<AgentHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let current = true;
    setData(null);
    setError(null);
    api<AgentHistory>(`/agent/history?range=${range}`)
      .then((result) => {
        if (!current) return;
        if (result && Array.isArray(result.deliveries)) {
          setData(result);
        } else {
          setError(friendlyError(null));
        }
      })
      .catch((caught: unknown) => {
        if (current) {
          setError(friendlyError(caught));
        }
      });
    return () => {
      current = false;
    };
  }, [range, reloadKey]);

  return (
    <section>
      <h1>History</h1>
      <p className="page-intro">
        Orders you delivered and what you collected. Pick a period to see more.
      </p>
      <div className="chips" role="group" aria-label="Period">
        {RANGES.map((entry) => (
          <button
            key={entry.value}
            type="button"
            className={range === entry.value ? 'chip active' : 'chip'}
            aria-pressed={range === entry.value}
            onClick={() => setRange(entry.value)}
          >
            {entry.label}
          </button>
        ))}
      </div>
      {error && (
        <div className="error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}
      {!data && !error && (
        <p className="status" role="status">
          Loading…
        </p>
      )}
      {data && (
        <>
          <p>
            <strong>{data.count}</strong> delivered · collected{' '}
            <strong>{formatKes(data.collectedKes)}</strong>
          </p>
          {data.count > data.deliveries.length && (
            <p className="muted">
              Showing the latest {data.deliveries.length}. Totals include all.
            </p>
          )}
          {data.deliveries.length === 0 && (
            <p className="muted">No deliveries in this period.</p>
          )}
          <ul className="list">
            {data.deliveries.map((entry) => (
              <li key={entry.id} className="item">
                <div className="row">
                  {entry.openOrderId ? (
                    <Link to={`/agent/orders/${entry.openOrderId}`}>
                      <strong>{entry.orderNo}</strong>
                    </Link>
                  ) : (
                    <strong>{entry.orderNo}</strong>
                  )}
                  <span>{formatKes(entry.amountKes)}</span>
                </div>
                <div className="muted">
                  {formatNairobi(entry.deliveredAt)} · {entry.county} ·{' '}
                  {entry.method === 'CASH' ? 'Cash' : 'M-Pesa'}
                </div>
                <div>
                  {entry.items
                    .map((item) => `${item.quantity} × ${item.productName}`)
                    .join(', ')}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
