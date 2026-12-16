import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import {
  cashActionError,
  cashHeadline,
  parseKes,
  type AgentCash,
} from '../../lib/cash.js';
import { friendlyError } from '../../lib/errors.js';
import { formatKes, formatNairobi } from '../../lib/format.js';

type Form = 'expense' | 'handover' | null;

// Agent: the money I hold (D69). Each evening the agent records the day's
// expenses and sends the rest by M-Pesa before 9 PM; the manager confirms.
export function AgentCashPage() {
  const [cash, setCash] = useState<AgentCash | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState<Form>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    setError(null);
    api<AgentCash>('/agent/cash')
      .then((data) => {
        if (!ignore) setCash(data);
      })
      .catch((caught: unknown) => {
        if (!ignore) setError(friendlyError(caught));
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  function open(next: Form) {
    setForm(next);
    setAmount(next === 'handover' && cash ? String(cash.heldKes) : '');
    setReason('');
    setCode('');
    setActionError(null);
    setSaved(null);
  }

  const amountKes = parseKes(amount);
  const ready =
    amountKes !== null && (form !== 'expense' || reason.trim().length >= 2);

  async function submit() {
    if (!form || amountKes === null) return;
    setBusy(true);
    setActionError(null);
    try {
      if (form === 'expense') {
        await api('/agent/cash/expenses', {
          method: 'POST',
          body: { amountKes, reason: reason.trim() },
        });
        setSaved(`Expense of ${formatKes(amountKes)} saved.`);
      } else {
        await api('/agent/cash/handovers', {
          method: 'POST',
          body: {
            amountKes,
            ...(code.trim() ? { mpesaCode: code.trim() } : {}),
          },
        });
        setSaved(
          `Sent ${formatKes(amountKes)} saved. The manager will confirm it.`,
        );
      }
      setForm(null);
      setReloadKey((key) => key + 1);
    } catch (caught: unknown) {
      setActionError(cashActionError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>My cash</h1>
      <p className="page-intro">
        Money from customers, cash or M-Pesa, stays with you until you send it
        to the company.
      </p>
      {error && (
        <div className="error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}
      {!cash && !error && (
        <p className="status" role="status">
          Loading…
        </p>
      )}
      {cash && (
        <>
          <div className="item">
            <div className="row">
              <strong>Still with you</strong>
              <strong className="text-lg">{formatKes(cash.heldKes)}</strong>
            </div>
            <p className={cash.heldFromEarlierDaysKes > 0 ? 'error' : 'muted'}>
              {cashHeadline(cash, cash.sendBy)}
            </p>
            <div className="mt-1 border-t border-grey-100 pt-1">
              <div className="fact">
                <span>Collected today</span>
                <span>{formatKes(cash.today.collectedKes)}</span>
              </div>
              <div className="fact">
                <span>Expenses today</span>
                <span>{formatKes(cash.today.expensesKes)}</span>
              </div>
              <div className="fact">
                <span>Sent today</span>
                <span>{formatKes(cash.today.sentKes)}</span>
              </div>
              {cash.waitingConfirmKes > 0 && (
                <div className="fact">
                  <span>Waiting for the manager to confirm</span>
                  <span>{formatKes(cash.waitingConfirmKes)}</span>
                </div>
              )}
            </div>
          </div>

          {saved && (
            <p className="status" role="status">
              {saved}
            </p>
          )}

          {!form && (
            <div className="actions wrap">
              <button
                type="button"
                className="secondary"
                onClick={() => open('expense')}
              >
                Add an expense
              </button>
              <button
                type="button"
                className="primary"
                disabled={cash.heldKes <= 0}
                onClick={() => open('handover')}
              >
                I sent money
              </button>
            </div>
          )}

          {form && (
            <form
              className="item editor"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <strong>
                {form === 'expense'
                  ? 'Add an expense'
                  : 'I sent money by M-Pesa'}
              </strong>
              <label className="field">
                Amount (KES)
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
              {form === 'expense' ? (
                <label className="field">
                  What it was for
                  <input
                    required
                    maxLength={200}
                    placeholder="For example: boda fare"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              ) : (
                <label className="field">
                  M-Pesa code from the SMS (optional)
                  <input
                    maxLength={12}
                    autoCapitalize="characters"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                  />
                </label>
              )}
              {actionError && (
                <p className="error" role="alert">
                  {actionError}
                </p>
              )}
              <div className="actions">
                <button
                  type="submit"
                  className="primary flex-1"
                  disabled={busy || !ready}
                >
                  {busy ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  className="link"
                  onClick={() => setForm(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <h2>Sent in the last two weeks</h2>
          {cash.handovers.length === 0 && (
            <p className="muted">Nothing sent yet.</p>
          )}
          <ul className="list">
            {cash.handovers.map((row) => (
              <li key={row.id} className="item">
                <div className="row">
                  <strong>{formatKes(row.amountKes)}</strong>
                  <span>{row.confirmedAt ? 'Confirmed' : 'Waiting'}</span>
                </div>
                <div className="muted">
                  {formatNairobi(row.createdAt)}
                  {row.mpesaCode ? ` · ${row.mpesaCode}` : ''}
                </div>
              </li>
            ))}
          </ul>

          <h2>Expenses in the last two weeks</h2>
          {cash.expenses.length === 0 && (
            <p className="muted">No expenses recorded.</p>
          )}
          <ul className="list">
            {cash.expenses.map((row) => (
              <li key={row.id} className="item">
                <div className="row">
                  <strong>{formatKes(row.amountKes)}</strong>
                  <span>{row.spentOn}</span>
                </div>
                <div className="muted">{row.reason}</div>
              </li>
            ))}
          </ul>
          <p className="muted">
            Made a mistake? Tell the manager. Saved amounts cannot be changed in
            the app yet.
          </p>
        </>
      )}
    </section>
  );
}
