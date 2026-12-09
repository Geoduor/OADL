import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import { formatKes, formatNairobi } from '../../lib/format.js';
import { PlusIcon } from '../../components/Icons.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { statusLabel } from '../../lib/status-text.js';
import {
  ORDER_STATUSES,
  type ManagerOrderList,
  type OrderStatus,
} from '../../lib/types.js';

// Read-only list for now. Open, assign and the other actions come next.
export function OrdersPage() {
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [data, setData] = useState<ManagerOrderList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    const query = new URLSearchParams({ limit: '50' });
    if (status) query.set('status', status);
    api<ManagerOrderList>(`/manager/orders?${query.toString()}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : 'Could not load orders',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

  return (
    <section>
      <div className="row mb-5">
        <h1>Orders</h1>
        <Link
          to="/manager/orders/new"
          className="primary linklike gap-2 no-underline"
        >
          <PlusIcon size={18} />
          New order
        </Link>
      </div>
      <div className="chips" role="group" aria-label="Filter by status">
        {(['', ...ORDER_STATUSES] as const).map((value) => (
          <button
            key={value || 'ALL'}
            type="button"
            className={status === value ? 'chip active' : 'chip'}
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
          >
            {value === '' ? 'All' : statusLabel(value)}
          </button>
        ))}
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="status">Loading…</p>}
      {data && data.orders.length === 0 && (
        <p className="muted">No orders yet.</p>
      )}
      {data && data.orders.length > 0 && (
        <>
          <p className="muted">
            Showing {data.orders.length} of {data.total}
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Status</th>
                  <th>Customer</th>
                  <th>County</th>
                  <th>Total</th>
                  <th>Agent</th>
                  <th>Placed</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link
                        to={`/manager/orders/${order.id}`}
                        className="font-bold"
                      >
                        {order.orderNo}
                      </Link>
                    </td>
                    <td>
                      <StatusBadge status={order.status} />
                      {order.paymentMismatch && (
                        <span
                          className="badge warn"
                          title="Amount collected differs from the total"
                        >
                          Amount differs
                        </span>
                      )}
                    </td>
                    <td>
                      {order.customerName}
                      <br />
                      <span className="muted">{order.customerPhone}</span>
                    </td>
                    <td>{order.county.name}</td>
                    <td>{formatKes(order.totalKes)}</td>
                    <td>{order.assignedAgent?.displayName ?? '—'}</td>
                    <td>{formatNairobi(order.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
