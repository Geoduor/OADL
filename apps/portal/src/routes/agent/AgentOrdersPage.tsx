import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { StatusBadge } from '../../components/StatusBadge.js';
import { api } from '../../lib/api.js';
import { formatKes } from '../../lib/format.js';
import { friendlyError } from '../../lib/errors.js';
import {
  countByStatus,
  filterAgentOrders,
  NO_FILTERS,
  type OrderFilters,
  type StatusFilter,
} from '../../lib/order-filters.js';
import type { AgentOrder } from '../../lib/types.js';

const STATUS_CHIPS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'DISPATCHED', label: 'Dispatched' },
  { value: 'RESCHEDULED', label: 'Rescheduled' },
  { value: 'UNRESPONSIVE', label: 'Unresponsive' },
];

// Agent: my open orders. The server returns only orders assigned to me.
export function AgentOrdersPage() {
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const [orders, setOrders] = useState<AgentOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<OrderFilters>(NO_FILTERS);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    setError(null);
    api<AgentOrder[]>('/agent/orders')
      .then((data) => {
        if (ignore) return;
        if (Array.isArray(data)) setOrders(data);
        else setError(friendlyError(null));
      })
      .catch((caught: unknown) => {
        if (!ignore) setError(friendlyError(caught));
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const counts = countByStatus(orders ?? []);
  const shown = orders ? filterAgentOrders(orders, filters) : [];

  return (
    <section>
      <h1>My orders</h1>
      <p className="page-intro">
        Orders given to you. Tap one to call the customer and record what
        happened.
      </p>
      {notice && <p className="notice">{notice}</p>}
      {error && (
        <div className="error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}
      {!orders && !error && (
        <p className="status" role="status">
          Loading…
        </p>
      )}
      {orders && orders.length > 0 && (
        <div className="filters">
          <div className="chips" role="group" aria-label="Status">
            {STATUS_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                className={
                  filters.status === chip.value ? 'chip active' : 'chip'
                }
                aria-pressed={filters.status === chip.value}
                onClick={() => setFilters({ ...filters, status: chip.value })}
              >
                {chip.label} ({counts[chip.value] ?? 0})
              </button>
            ))}
          </div>
          <label className="field flex items-center justify-between font-normal text-grey-600">
            Scheduled date
            <input
              type="date"
              value={filters.scheduledDate}
              onChange={(event) =>
                setFilters({ ...filters, scheduledDate: event.target.value })
              }
            />
          </label>
        </div>
      )}
      {orders?.length === 0 && (
        <p className="muted">No open orders right now.</p>
      )}
      {orders && orders.length > 0 && shown.length === 0 && (
        <p className="muted">
          No orders match these filters.{' '}
          <button
            type="button"
            className="link"
            onClick={() => setFilters(NO_FILTERS)}
          >
            Clear filters
          </button>
        </p>
      )}
      <ul className="list">
        {shown.map((order) => (
          <li key={order.id}>
            <Link to={`/agent/orders/${order.id}`} className="item block">
              <div className="row">
                <strong className="text-lg">{order.customerName}</strong>
                <StatusBadge status={order.status} />
              </div>
              <div className="mt-1 text-grey-800">
                {order.location}, {order.county.name}
              </div>
              <div className="mt-1 flex justify-between gap-3">
                <span>
                  {order.items
                    .map((item) => `${item.quantity} × ${item.product.name}`)
                    .join(', ')}
                </span>
                <strong>{formatKes(order.totalKes)}</strong>
              </div>
              {order.scheduledDate && (
                <div className="muted">Scheduled {order.scheduledDate}</div>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
