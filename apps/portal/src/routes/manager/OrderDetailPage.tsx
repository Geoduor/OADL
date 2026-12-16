import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, ApiError } from '../../lib/api.js';
import { formatKes, formatNairobi } from '../../lib/format.js';
import { orderCopyText } from '../../lib/order-text.js';
import { trackingLink } from '../../lib/tracking-link.js';
import {
  actionsFor,
  canAutoAssign,
  type ManagerAction,
} from '../../lib/order-actions.js';
import type {
  SamePhoneSummary,
  AgentView,
  ManagerOrderDetail,
  StockShortfall,
} from '../../lib/types.js';
import { OrderReturns } from '../../components/OrderReturns.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { agentOptionLabel, offDutyWarning } from '../../lib/duty.js';
import { methodLabel, statusLabel } from '../../lib/status-text.js';
import { failureLabel, reviewWhyLabel } from '../../lib/failed-delivery.js';
import { openOrderLines, pastOrdersText } from '../../lib/same-phone.js';

function messageOf(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'Something went wrong';
}

function shortfallsOf(caught: unknown): StockShortfall[] | null {
  if (!(caught instanceof ApiError) || caught.status !== 409) return null;
  const body = caught.body as { code?: string; shortfalls?: StockShortfall[] };
  return body?.code === 'INSUFFICIENT_STOCK' && body.shortfalls
    ? body.shortfalls
    : null;
}

// Manager: one order in full, and the moves allowed from its status. The
// server decides what is legal; this screen only asks and shows the answer.
export function OrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<ManagerOrderDetail | null>(null);
  const [agents, setAgents] = useState<AgentView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<ManagerAction | null>(null);
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [agentUserId, setAgentUserId] = useState('');
  const [shortfalls, setShortfalls] = useState<StockShortfall[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const load = useCallback(async () => {
    try {
      const [detail, agentList] = await Promise.all([
        api<ManagerOrderDetail>(`/manager/orders/${id}`),
        api<AgentView[]>('/agents'),
      ]);
      setOrder(detail);
      setAgents(agentList);
      setError(null);
    } catch (caught) {
      setError(messageOf(caught));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  function choose(next: ManagerAction) {
    setAction(next);
    setReason('');
    setDate('');
    setAgentUserId('');
    setShortfalls(null);
    setError(null);
  }

  // US-13: the system picks the agent. When nobody qualifies the order stays
  // as it is and the server's reason is shown.
  async function autoAssign() {
    setBusy(true);
    setError(null);
    try {
      await api(`/manager/orders/${id}/auto-assign`, { method: 'POST' });
      setAction(null);
      await load();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  async function submit(overrideStock = false) {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/manager/orders/${id}/status`, {
        method: 'POST',
        body: {
          to: action.to,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(action.needs === 'date' ? { scheduledDate: date } : {}),
          ...(action.needs === 'agent' ? { agentUserId } : {}),
          ...(overrideStock ? { overrideStock: true } : {}),
        },
      });
      setAction(null);
      setShortfalls(null);
      await load();
    } catch (caught) {
      const short = shortfallsOf(caught);
      if (short) {
        setShortfalls(short);
      } else {
        setError(messageOf(caught));
      }
    } finally {
      setBusy(false);
    }
  }

  if (!order) {
    return error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : (
      <p className="status">Loading…</p>
    );
  }

  const currentAgentId = order.assignedAgent?.userId;
  const assignable = agents
    .filter((agent) => agent.active && agent.status === 'ACTIVE')
    .filter(
      (agent) =>
        !(action?.excludeCurrentAgent && agent.userId === currentAgentId),
    )
    .map((agent) => ({
      agent,
      covers: agent.counties.some((county) => county.id === order.county.id),
    }))
    // Agents who cover the order's county first, on-duty agents before
    // off-duty ones (D59).
    .sort(
      (a, b) =>
        Number(b.covers) - Number(a.covers) ||
        Number(b.agent.onDuty) - Number(a.agent.onDuty),
    );
  const chosen = assignable.find(({ agent }) => agent.userId === agentUserId);
  const chosenOffDuty = chosen && !chosen.agent.onDuty ? chosen.agent : null;

  const ready =
    !!action &&
    (action.needs !== 'reason' || reason.trim().length > 0) &&
    (action.needs !== 'date' || date.length > 0) &&
    (action.needs !== 'agent' || agentUserId.length > 0);

  const trackingUrl = order
    ? trackingLink(
        import.meta.env['VITE_STOREFRONT_URL'] as string | undefined,
        order.trackingToken,
      )
    : null;

  async function copyTracking() {
    if (!trackingUrl) return;
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setError('Could not copy. Your browser blocked clipboard access.');
    }
  }

  async function copyDetails() {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(orderCopyText(order));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy. Your browser blocked clipboard access.');
    }
  }

  return (
    <section>
      <p>
        <Link to="/manager/orders">← All orders</Link>
      </p>
      <div className="row order-head">
        <div className="title-group">
          <h1>{order.orderNo}</h1>
          <StatusBadge status={order.status} />
        </div>
        <div className="actions wrap">
          <button
            type="button"
            className="secondary"
            onClick={() => void copyDetails()}
          >
            {copied ? 'Copied' : 'Copy order details'}
          </button>
          {trackingUrl && (
            <button
              type="button"
              className="secondary"
              onClick={() => void copyTracking()}
            >
              {copiedLink ? 'Copied' : 'Copy tracking link'}
            </button>
          )}
        </div>
      </div>
      {order.needsManagerSince &&
        order.status !== 'DELIVERED' &&
        order.status !== 'CANCELLED' && (
          <p className="notice" role="status">
            Needs your decision: {reviewWhyLabel(order.needsManagerWhy)}. Call
            the customer, then give a new date, move it to another agent, or
            cancel it if you cannot reach them. The agent cannot move it until
            you do.
          </p>
        )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="grid2">
        <div className="item">
          <h2>Customer</h2>
          <p>
            {order.customerName}
            <br />
            <span className="muted">{order.customerPhone}</span>
            <br />
            {order.location}, {order.county.name}
          </p>
          {order.notes && <p className="muted">Note: {order.notes}</p>}
          <p className="muted">
            Placed {formatNairobi(order.createdAt)}
            {order.source === 'MANAGER_CREATED' ? ' · entered by manager' : ''}
          </p>
          <SamePhone summary={order.samePhone} />
        </div>
        <div className="item">
          <h2>Order</h2>
          <ul className="plain">
            {order.items.map((item, index) => (
              <li key={index}>
                {item.quantity} × {item.product.name} —{' '}
                {formatKes(item.lineTotalKes)}
              </li>
            ))}
          </ul>
          <p>
            <strong>Total {formatKes(order.totalKes)}</strong>
          </p>
          <p className="muted">
            Agent: {order.assignedAgent?.displayName ?? 'none'}
            {order.scheduledDate ? ` · scheduled ${order.scheduledDate}` : ''}
            {order.attemptCount > 0 ? ` · attempts ${order.attemptCount}` : ''}
          </p>
          {order.lastFailureReason && (
            <p className="muted">
              Last failed try: {failureLabel(order.lastFailureReason)}
            </p>
          )}
        </div>
      </div>

      {order.payments.length > 0 && (
        <div className="item">
          <h2>Payment</h2>
          <ul className="plain">
            {order.payments.map((payment, index) => (
              <li key={index}>
                {formatKes(payment.amountKes)} by {methodLabel(payment.method)}{' '}
                — collected by {payment.agent?.displayName ?? 'unknown'},{' '}
                {formatNairobi(payment.createdAt)}
              </li>
            ))}
          </ul>
          {order.paymentMismatch && (
            <p className="error">
              Amount collected ({formatKes(order.paidKes)}) differs from the
              total ({formatKes(order.totalKes)}).
            </p>
          )}
        </div>
      )}

      <OrderReturns order={order} onSaved={setOrder} />

      <h2>Actions</h2>
      {actionsFor(order.status).length === 0 ? (
        <p className="muted">No further actions for this order.</p>
      ) : (
        <div className="actions wrap">
          {canAutoAssign(order) && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => void autoAssign()}
            >
              Auto-assign
            </button>
          )}
          {actionsFor(order.status).map((option) => (
            <button
              key={option.key}
              type="button"
              className={option.danger ? 'secondary danger' : 'secondary'}
              onClick={() => choose(option)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

      {action && (
        <form
          className="item editor"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <strong>{action.label}</strong>
          {action.needs === 'agent' && (
            <label className="field">
              Agent
              <select
                value={agentUserId}
                onChange={(event) => setAgentUserId(event.target.value)}
                required
              >
                <option value="">Choose an agent</option>
                {assignable.map(({ agent, covers }) => (
                  <option key={agent.userId} value={agent.userId}>
                    {agentOptionLabel(agent.displayName, covers, agent.onDuty)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {action.needs === 'agent' && chosenOffDuty && (
            <p className="warn-box" role="status">
              {offDutyWarning(chosenOffDuty.displayName)}
            </p>
          )}
          {action.needs === 'date' && (
            <label className="field">
              New date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </label>
          )}
          {(action.needs === 'reason' || action.needs === 'date') && (
            <label className="field">
              {action.needs === 'reason'
                ? 'Reason (required)'
                : 'Reason (optional)'}
              <input
                type="text"
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required={action.needs === 'reason'}
              />
            </label>
          )}
          {shortfalls && (
            <div className="warn-box" role="alert">
              <strong>This agent does not have enough stock:</strong>
              <ul className="plain">
                {shortfalls.map((short) => (
                  <li key={short.productName}>
                    {short.productName}: needs {short.needed}, has{' '}
                    {short.available}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => void submit(true)}
              >
                Assign anyway
              </button>
            </div>
          )}
          <div className="actions">
            <button type="submit" className="primary" disabled={busy || !ready}>
              {busy ? 'Saving…' : 'Confirm'}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => setAction(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <h2>History</h2>
      <ul className="list">
        {order.history.map((entry, index) => (
          <li key={index} className="item">
            <strong>
              {entry.fromStatus ? `${statusLabel(entry.fromStatus)} → ` : ''}
              {statusLabel(entry.toStatus)}
            </strong>
            <br />
            <span className="muted">
              {formatNairobi(entry.createdAt)}
              {entry.changedBy ? ` · ${entry.changedBy.name}` : ''}
              {entry.agent ? ` · agent ${entry.agent.displayName}` : ''}
            </span>
            {entry.failureReason && (
              <div>Why: {failureLabel(entry.failureReason)}</div>
            )}
            {entry.reason && <div>{entry.reason}</div>}
          </li>
        ))}
      </ul>
    </section>
  );
}

// Other orders from the same phone number (information only, nothing is
// blocked). An open one is likely a duplicate: check before confirming.
function SamePhone({ summary }: { summary: SamePhoneSummary }) {
  const open = openOrderLines(summary);
  const past = pastOrdersText(summary);
  if (open.length === 0 && !past) return null;
  return (
    <div className="notice" role="note">
      {open.length > 0 && (
        <>
          <strong>
            Same phone number has {open.length} other open{' '}
            {open.length === 1 ? 'order' : 'orders'}. Check it is not a
            duplicate.
          </strong>
          <ul className="plain">
            {summary.openOrders.map((other, index) => (
              <li key={other.id}>
                <Link to={`/manager/orders/${other.id}`}>{open[index]}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {past && <span>{past}</span>}
    </div>
  );
}
