import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import type { ManagerCash } from '../../lib/cash.js';
import { friendlyActionError, friendlyError } from '../../lib/errors.js';
import { formatKes, formatNairobi } from '../../lib/format.js';

// Manager: money still with each agent (D69). Agents send the day's money,
// less expenses, by M-Pesa before 9 PM; the manager confirms what arrived.
// Money still held from earlier days is flagged at the top.
export function CashPage() {
  const [data, setData] = useState<ManagerCash | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    setError(null);
    api<ManagerCash>('/manager/cash')
      .then((result) => {
        if (!ignore) setData(result);
      })
      .catch((caught: unknown) => {
        if (!ignore) setError(friendlyError(caught));
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  async function confirm(id: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await api(`/manager/cash/handovers/${id}/confirm`, { method: 'POST' });
      setReloadKey((key) => key + 1);
    } catch (caught: unknown) {
      setActionError(friendlyActionError(caught));
    } finally {
      setBusyId(null);
    }
  }

  const late =
    data?.agents.filter((row) => row.heldFromEarlierDaysKes > 0) ?? [];

  return (
    <section>
      <h1>Cash with agents</h1>
      <p className="page-intro">
        Collected minus expenses minus sent. Agents send by M-Pesa before{' '}
        {data?.sendBy ?? '21:00'}; confirm each one when it reaches you.{' '}
        <Link to="/manager/payments">See payments collected</Link>
      </p>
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
          {late.length > 0 && (
            <div className="error" role="alert">
              <p>
                <strong>Not sent from earlier days:</strong>{' '}
                {late
                  .map(
                    (row) =>
                      `${row.agentName} ${formatKes(row.heldFromEarlierDaysKes)}`,
                  )
                  .join(', ')}
              </p>
            </div>
          )}

          <h2>Waiting for you to confirm</h2>
          {actionError && (
            <p className="error" role="alert">
              {actionError}
            </p>
          )}
          {data.waitingConfirm.length === 0 && (
            <p className="muted">Nothing waiting.</p>
          )}
          <ul className="list">
            {data.waitingConfirm.map((row) => (
              <li key={row.id} className="item">
                <div className="row">
                  <strong>
                    {row.agentName} sent {formatKes(row.amountKes)}
                  </strong>
                  <button
                    type="button"
                    className="primary"
                    disabled={busyId !== null}
                    onClick={() => void confirm(row.id)}
                  >
                    {busyId === row.id ? 'Saving…' : 'Received'}
                  </button>
                </div>
                <div className="muted">
                  {formatNairobi(row.createdAt)}
                  {row.mpesaCode ? ` · M-Pesa ${row.mpesaCode}` : ''}
                </div>
              </li>
            ))}
          </ul>

          <h2>Each agent</h2>
          {data.agents.length === 0 && (
            <p className="muted">No money recorded yet.</p>
          )}
          <ul className="list">
            {data.agents.map((row) => (
              <li
                key={row.agentUserId}
                className={
                  row.heldFromEarlierDaysKes > 0 ? 'item border-ink' : 'item'
                }
              >
                <div className="row">
                  <strong>{row.agentName}</strong>
                  <strong className="text-lg">{formatKes(row.heldKes)}</strong>
                </div>
                <div className="mt-1 border-t border-grey-100 pt-1">
                  <div className="fact">
                    <span>Collected</span>
                    <span>{formatKes(row.collectedKes)}</span>
                  </div>
                  <div className="fact">
                    <span>Expenses</span>
                    <span>{formatKes(row.expensesKes)}</span>
                  </div>
                  <div className="fact">
                    <span>Sent</span>
                    <span>{formatKes(row.sentKes)}</span>
                  </div>
                  {row.waitingConfirmKes > 0 && (
                    <div className="fact">
                      <span>Of that, not confirmed</span>
                      <span>{formatKes(row.waitingConfirmKes)}</span>
                    </div>
                  )}
                  {row.heldFromEarlierDaysKes > 0 && (
                    <div className="fact">
                      <span>Not sent from earlier days</span>
                      <span>{formatKes(row.heldFromEarlierDaysKes)}</span>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <h2>Expenses in the last two weeks</h2>
          {data.expenses.length === 0 && (
            <p className="muted">No expenses recorded.</p>
          )}
          <ul className="list">
            {data.expenses.map((row) => (
              <li key={row.id} className="item">
                <div className="row">
                  <strong>
                    {row.agentName}: {formatKes(row.amountKes)}
                  </strong>
                  <span>{row.spentOn}</span>
                </div>
                <div className="muted">{row.reason}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
