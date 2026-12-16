import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import { formatKes, formatNairobi } from '../../lib/format.js';
import { PlusIcon } from '../../components/Icons.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { repeatBadgeText } from '../../lib/same-phone.js';
import { statusLabel } from '../../lib/status-text.js';
import {
  ORDER_STATUSES,
  type ManagerOrderList,
  type ManagerOrderRow,
  type OrderStatus,
} from '../../lib/types.js';

// 'NEEDS': open orders waiting on the manager's decision (D68, D70).
type Filter = OrderStatus | '' | 'NEEDS';

// Read-only list for now. Open, assign and the other actions come next.
export function OrdersPage() {
  const [status, setStatus] = useState<Filter>('');
  const [data, setData] = useState<ManagerOrderList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    const query = new URLSearchParams({ limit: '50' });
    if (status === 'NEEDS') query.set('needsManager', 'true');
    else if (status) query.set('status', status);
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
      <div className="row mb-4">
        <h1>Orders</h1>
        <Link
          to="/manager/orders/new"
          className="primary linklike gap-2 no-underline"
        >
          <PlusIcon size={18} />
          New order
        </Link>
      </div>
      <p className="page-intro">
        Every order from the shop and from phone calls. Tap an order to confirm
        it, give it to an agent or cancel it.
      </p>
      <div
        className="chips -mx-4 flex-nowrap overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
        role="group"
        aria-label="Filter by status"
      >
        {(['', 'NEEDS', ...ORDER_STATUSES] as const).map((value) => (
          <button
            key={value || 'ALL'}
            type="button"
            className={status === value ? 'chip active' : 'chip'}
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
          >
            {filterLabel(value)}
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
        <div className="item text-center">
          <p className="m-0 font-semibold">
            {status === ''
              ? 'No orders yet.'
              : status === 'NEEDS'
                ? 'No orders are waiting on you.'
                : `No ${statusLabel(status).toLowerCase()} orders.`}
          </p>
          <p className="muted m-0 mt-1">
            New orders from the shop appear here by themselves. For a customer
            who calls you, use New order.
          </p>
        </div>
      )}
      {data && data.orders.length > 0 && (
        <>
          <p className="muted">
            Showing {data.orders.length} of {data.total}
          </p>
          {/* Phone: one card per order. */}
          <ul className="list md:hidden">
            {data.orders.map((order) => (
              <li key={order.id}>
                <Link
                  to={`/manager/orders/${order.id}`}
                  className="item block no-underline"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid">
                      <strong className="text-[1.05rem]">
                        {order.customerName}
                      </strong>
                      <span className="text-sm text-grey-600">
                        {order.orderNo}
                      </span>
                    </span>
                    <StatusBadge status={order.status} />
                  </div>
                  {needsYou(order) && (
                    <span className="badge warn mt-2">Needs your decision</span>
                  )}
                  {order.paymentMismatch && (
                    <span className="badge warn mt-2">Amount differs</span>
                  )}
                  {repeatBadgeText(order.otherOpenOrders) && (
                    <span className="badge warn mt-2">
                      {repeatBadgeText(order.otherOpenOrders)}
                    </span>
                  )}
                  <div className="mt-2 border-t border-grey-100 pt-1">
                    <div className="fact">
                      <span>County</span>
                      <span>{order.county.name}</span>
                    </div>
                    <div className="fact">
                      <span>Agent</span>
                      <span>
                        {order.assignedAgent?.displayName ?? 'Not assigned'}
                      </span>
                    </div>
                    <div className="fact">
                      <span>Placed</span>
                      <span>{formatNairobi(order.createdAt)}</span>
                    </div>
                    <div className="fact">
                      <span>Total</span>
                      <strong>{formatKes(order.totalKes)}</strong>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {/* Wide screens: a table. */}
          <div className="table-wrap hidden md:block">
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
                      {needsYou(order) && (
                        <span className="badge warn">Needs your decision</span>
                      )}
                      {order.paymentMismatch && (
                        <span
                          className="badge warn"
                          title="Amount collected differs from the total"
                        >
                          Amount differs
                        </span>
                      )}
                      {repeatBadgeText(order.otherOpenOrders) && (
                        <span className="badge warn">
                          {repeatBadgeText(order.otherOpenOrders)}
                        </span>
                      )}
                    </td>
                    <td>
                      {order.customerName}
                      <br />
                      <span className="muted">{order.customerPhone}</span>
                    </td>
                    <td>{order.county.name}</td>
                    <td className="whitespace-nowrap">
                      {formatKes(order.totalKes)}
                    </td>
                    <td>{order.assignedAgent?.displayName ?? '—'}</td>
                    <td className="whitespace-nowrap">
                      {formatNairobi(order.createdAt)}
                    </td>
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

function filterLabel(value: Filter): string {
  if (value === '') return 'All';
  if (value === 'NEEDS') return 'Needs you';
  return statusLabel(value);
}

function needsYou(order: ManagerOrderRow): boolean {
  return (
    order.needsManagerSince !== null &&
    order.status !== 'DELIVERED' &&
    order.status !== 'CANCELLED'
  );
}
