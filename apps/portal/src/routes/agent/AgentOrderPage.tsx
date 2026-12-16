import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BackIcon, PhoneIcon } from '../../components/Icons.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { api } from '../../lib/api.js';
import { agentActionsFor, type AgentAction } from '../../lib/agent-actions.js';
import { ApiError } from '../../lib/api.js';
import { friendlyActionError, friendlyError } from '../../lib/errors.js';
import { agentAccessUntil } from '../../lib/customer-access.js';
import {
  failureLabel,
  failureOptionsFor,
  type FailureOption,
} from '../../lib/failed-delivery.js';
import { formatKes, formatNairobi } from '../../lib/format.js';
import type { AgentOrder } from '../../lib/types.js';

type Method = 'CASH' | 'MPESA';

// Agent: one order, and the moves an agent may make. Delivering records how
// much the customer paid and by which method (D34); a different amount is
// allowed and the manager sees it flagged.
export function AgentOrderPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<AgentOrder | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [action, setAction] = useState<AgentAction | null>(null);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<Method>('CASH');
  const [amount, setAmount] = useState('');
  const [failure, setFailure] = useState<FailureOption | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let ignore = false;
    setOrder(null);
    setLoadError(null);
    api<AgentOrder>(`/agent/orders/${id}`)
      .then((data) => {
        if (ignore) return;
        if (data && Array.isArray(data.items)) setOrder(data);
        else setLoadError(friendlyError(null));
      })
      .catch((caught: unknown) => {
        if (!ignore) setLoadError(friendlyError(caught));
      });
    return () => {
      ignore = true;
    };
  }, [id, reloadKey]);

  function choose(next: AgentAction) {
    setAction(next);
    setActionError(null);
    setDate('');
    setReason('');
    setMethod('CASH');
    setFailure(null);
    setAmount(order ? String(order.totalKes) : '');
  }

  async function submit() {
    if (!action || !order) return;
    setBusy(true);
    setActionError(null);
    try {
      const to = action.needs === 'failure' && failure ? failure.to : action.to;
      const needsDate =
        action.needs === 'date' ||
        (action.needs === 'failure' && failure?.to === 'RESCHEDULED');
      const body = {
        to,
        ...(needsDate ? { scheduledDate: date } : {}),
        ...(action.needs === 'failure' && failure
          ? { failureReason: failure.reason }
          : {}),
        ...(action.needs === 'payment'
          ? { paymentMethod: method, amountKes: Number(amount) }
          : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      };
      const result = await api<
        AgentOrder | { id: string; status: 'DELIVERED' }
      >(`/agent/orders/${id}/status`, { method: 'POST', body });
      if (action.to === 'DELIVERED') {
        // A delivered order leaves the agent's list at once. The orders list
        // is the screen that shows the notice (it used to go to Home, which
        // did not show it).
        void navigate('/agent/orders', {
          replace: true,
          state: { notice: `${order.orderNo} marked as delivered.` },
        });
        return;
      }
      setOrder(result as AgentOrder);
      setAction(null);
    } catch (caught) {
      setActionError(
        isWithManager(caught)
          ? 'This order is with the manager now. Wait for his decision.'
          : friendlyActionError(caught),
      );
    } finally {
      setBusy(false);
    }
  }

  if (!order) {
    return loadError ? (
      <>
        <div className="error" role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
        <BackToOrders />
      </>
    ) : (
      <p className="status" role="status">
        Loading…
      </p>
    );
  }

  const amountNumber = Number(amount);
  const withManager = order.needsManagerSince !== null;
  const actions = agentActionsFor(order.status, withManager);
  const failureNeedsDate =
    action?.needs === 'failure' && failure?.to === 'RESCHEDULED';
  const ready =
    !!action &&
    (action.needs !== 'date' || date.length > 0) &&
    (action.needs !== 'failure' ||
      (!!failure &&
        (!failureNeedsDate || date.length > 0) &&
        (!failure.needsNote || reason.trim().length > 0))) &&
    (action.needs !== 'payment' ||
      (Number.isInteger(amountNumber) && amountNumber > 0));

  return (
    <section>
      <BackToOrders />
      <div className="row order-head">
        <h1 className="text-[1.4rem]">{order.orderNo}</h1>
        <StatusBadge status={order.status} />
      </div>
      {actionError && (
        <p className="error" role="alert">
          {actionError}
        </p>
      )}
      <div className="item overflow-hidden p-0">
        <div className="grid gap-1 p-4">
          <strong className="text-xl">{order.customerName}</strong>
          <span className="text-grey-800">
            {order.location}, {order.county.name}
          </span>
        </div>
        <a
          href={`tel:${order.customerPhone}`}
          className="flex min-h-14 items-center justify-center gap-2.5 bg-ink text-[1.05rem] font-extrabold text-paper no-underline hover:bg-grey-800"
        >
          <PhoneIcon size={20} />
          Call {order.customerPhone}
        </a>
      </div>
      <ul className="plain mt-4 border-b border-grey-200 pb-3 text-[1.05rem]">
        {order.items.map((item, index) => (
          <li key={index}>
            {item.quantity} × {item.product.name}
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between">
        <span className="text-[1.05rem] font-bold">
          {order.status === 'DELIVERED' ? 'Total' : 'Collect'}
        </span>
        <span className="big">{formatKes(order.totalKes)}</span>
      </div>
      {order.scheduledDate && (
        <p className="muted mt-1">Scheduled {order.scheduledDate}</p>
      )}
      {order.lastFailureReason && (
        <p className="muted mt-1">
          Last try: {failureLabel(order.lastFailureReason)}
        </p>
      )}
      {withManager && (
        <p className="notice mt-3" role="status">
          This order is with the manager now. He will call the customer and
          decide the next step.
        </p>
      )}

      {order.status === 'DELIVERED' && order.deliveredAt && (
        <p className="muted mt-3">
          Delivered {formatNairobi(order.deliveredAt)}. You can see this
          customer&apos;s details until{' '}
          {formatNairobi(agentAccessUntil(order.deliveredAt))}, in case they get
          in touch.
        </p>
      )}

      <h2>What happened?</h2>
      {actions.length === 0 ? (
        <p className="muted">Nothing to do on this order.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {actions.map((option) => (
            <button
              key={option.key}
              type="button"
              className={
                option.to === 'DELIVERED'
                  ? 'primary col-span-2 min-h-16 text-lg'
                  : 'secondary min-h-14'
              }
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
          {action.needs === 'payment' && (
            <>
              <fieldset className="field grid-cols-2">
                <legend className="mb-2">Paid by</legend>
                <label className="check min-h-12 rounded-xl border-[1.5px] border-grey-400 bg-paper px-3 has-checked:border-ink has-checked:bg-ink has-checked:text-paper">
                  <input
                    type="radio"
                    name="method"
                    checked={method === 'CASH'}
                    onChange={() => setMethod('CASH')}
                  />
                  Cash
                </label>
                <label className="check min-h-12 rounded-xl border-[1.5px] border-grey-400 bg-paper px-3 has-checked:border-ink has-checked:bg-ink has-checked:text-paper">
                  <input
                    type="radio"
                    name="method"
                    checked={method === 'MPESA'}
                    onChange={() => setMethod('MPESA')}
                  />
                  M-Pesa
                </label>
              </fieldset>
              <label className="field">
                Amount received (KES)
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  required
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
              {amountNumber !== order.totalKes && amount !== '' && (
                <p className="muted">
                  This is different from {formatKes(order.totalKes)}. The
                  manager will see it flagged.
                </p>
              )}
            </>
          )}
          {action.needs === 'failure' && (
            <fieldset className="field">
              <legend className="mb-2">Why?</legend>
              {failureOptionsFor(order.status).map((option) => (
                <label
                  key={option.reason}
                  className="check min-h-12 rounded-xl border-[1.5px] border-grey-400 bg-paper px-3 has-checked:border-ink has-checked:bg-ink has-checked:text-paper"
                >
                  <input
                    type="radio"
                    name="failure"
                    checked={failure?.reason === option.reason}
                    onChange={() => setFailure(option)}
                  />
                  {option.label}
                </label>
              ))}
              {failure && <p className="muted mt-1">{failure.next}</p>}
            </fieldset>
          )}
          {(action.needs === 'date' || failureNeedsDate) && (
            <label className="field">
              New date
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
          )}
          {(action.to === 'UNRESPONSIVE' || action.to === 'RESCHEDULED') && (
            <label className="field">
              {failure?.needsNote ? 'What happened?' : 'Note (optional)'}
              <input
                maxLength={500}
                required={failure?.needsNote === true}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          )}
          <div className="actions">
            <button
              type="submit"
              className="primary flex-1"
              disabled={busy || !ready}
            >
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
    </section>
  );
}

function BackToOrders() {
  return (
    <Link
      to="/agent/orders"
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 font-semibold no-underline"
    >
      <BackIcon size={18} />
      My orders
    </Link>
  );
}

// 409 WITH_MANAGER: the order waits on the manager's decision (D70).
function isWithManager(caught: unknown): boolean {
  if (!(caught instanceof ApiError) || caught.status !== 409) return false;
  const body = caught.body as { code?: unknown } | null;
  return body?.code === 'WITH_MANAGER';
}
