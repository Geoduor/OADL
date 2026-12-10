import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import { formatKes } from '../../lib/format.js';
import { dutyLabel } from '../../lib/duty.js';
import { friendlyError } from '../../lib/errors.js';
import type { AgentOverview, StockRow } from '../../lib/types.js';

// Agent: today at a glance. "Collected" is what the agent recorded at
// delivery, cash and M-Pesa together (D38, D57), not earnings: there is no
// fee rule yet (Q34).
export function AgentHomePage() {
  const [overview, setOverview] = useState<AgentOverview | null>(null);
  const [stock, setStock] = useState<StockRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const [dutyBusy, setDutyBusy] = useState(false);
  const [dutyError, setDutyError] = useState<string | null>(null);

  // The agent's own on/off duty switch (D59).
  async function toggleDuty(next: boolean) {
    setDutyBusy(true);
    setDutyError(null);
    try {
      const result = await api<{ onDuty: boolean }>('/agent/duty', {
        method: 'PUT',
        body: { onDuty: next },
      });
      setOverview((current) =>
        current ? { ...current, onDuty: result.onDuty } : current,
      );
    } catch (caught) {
      setDutyError(friendlyError(caught));
    } finally {
      setDutyBusy(false);
    }
  }

  useEffect(() => {
    let ignore = false;
    setError(null);
    Promise.all([
      api<AgentOverview>('/agent/overview'),
      api<StockRow[]>('/agent/stock'),
    ])
      .then(([o, s]) => {
        if (ignore) return;
        if (o && Array.isArray(s)) {
          setOverview(o);
          setStock(s);
        } else {
          setError(friendlyError(null));
        }
      })
      .catch((caught: unknown) => {
        if (!ignore) setError(friendlyError(caught));
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);
  return (
    <section>
      <h1>Today</h1>
      <p className="page-intro">
        Your day at a glance. Tap a line to see those orders.
      </p>
      {error && (
        <div className="error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}
      {!overview && !error && (
        <p className="status" role="status">
          Loading…
        </p>
      )}
      {overview && (
        <>
          <div
            className={`item mb-4 flex items-center justify-between gap-3 ${
              overview.onDuty ? '' : 'bg-grey-100'
            }`}
          >
            <div className="grid gap-0.5">
              <strong>{dutyLabel(overview.onDuty)}</strong>
              <span className="text-sm text-grey-800">
                {overview.onDuty
                  ? 'New orders can be given to you automatically.'
                  : 'Automatic assignment skips you. The manager can still give you an order.'}
              </span>
            </div>
            <button
              type="button"
              className={
                overview.onDuty ? 'secondary shrink-0' : 'primary shrink-0'
              }
              disabled={dutyBusy}
              aria-pressed={overview.onDuty}
              onClick={() => void toggleDuty(!overview.onDuty)}
            >
              {dutyBusy
                ? 'Saving…'
                : overview.onDuty
                  ? 'Go off duty'
                  : 'Go on duty'}
            </button>
          </div>
          {dutyError && (
            <p className="error" role="alert">
              {dutyError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="grid gap-1 rounded-2xl bg-ink p-4 text-paper">
              <span className="text-sm text-grey-200">Completed today</span>
              <span className="big">
                {overview.completedToday.done} of {overview.completedToday.of}
              </span>
            </div>
            <div className="item grid gap-1 p-4">
              <span className="text-sm text-grey-600">Collected today</span>
              <span className="big text-[1.3rem] leading-[1.6] whitespace-nowrap [font-stretch:100%]">
                {formatKes(overview.collectedTodayKes)}
              </span>
              <span className="text-sm text-grey-600">
                Cash and M-Pesa, as you recorded it ({overview.deliveredToday}{' '}
                delivered)
              </span>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between">
            <h2 className="m-0">Open orders · {overview.open.total}</h2>
            <Link to="/agent/orders" className="font-semibold">
              See all
            </Link>
          </div>
          <ul className="plain item mt-2 px-4 py-0">
            {[
              ['Assigned', overview.open.assigned],
              ['Dispatched', overview.open.dispatched],
              ['Rescheduled', overview.open.rescheduled],
              ['Customer unresponsive', overview.open.unresponsive],
            ].map(([label, count]) => (
              <li
                key={label}
                className="border-b border-grey-100 last:border-b-0"
              >
                <Link
                  to="/agent/orders"
                  className="flex min-h-13 items-center justify-between text-[1.05rem] no-underline"
                >
                  <span>{label}</span>
                  <strong
                    className={
                      count === 0 ? 'text-xl text-grey-600' : 'text-xl'
                    }
                  >
                    {count}
                  </strong>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {stock && (
        <div className="item mt-5 flex items-center justify-between">
          <div className="grid gap-0.5">
            <span className="text-sm text-grey-600">My stock</span>
            {stock.length === 0 && (
              <span>No stock has been issued to you yet.</span>
            )}
            {stock.map((row) => (
              <span key={row.productId}>
                <strong>
                  {row.productName}: {row.available} free
                </strong>{' '}
                <span className="text-grey-600">({row.onHand} on hand)</span>
              </span>
            ))}
          </div>
          <Link to="/agent/stock" className="font-semibold">
            Details
          </Link>
        </div>
      )}
    </section>
  );
}
