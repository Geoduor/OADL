import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import { formatKes, nairobiDate } from '../../lib/format.js';
import type { PaymentsSummary } from '../../lib/types.js';

// Manager: what each agent has recorded as collected (D34, D38). It is a
// record of what agents said they received; what they still hold is on the
// cash page (D69).
export function PaymentsPage() {
  const [from, setFrom] = useState(() => nairobiDate());
  const [to, setTo] = useState(() => nairobiDate());
  const [data, setData] = useState<PaymentsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    const query = new URLSearchParams();
    if (from) query.set('from', from);
    if (to) query.set('to', to);
    api<PaymentsSummary>(`/manager/payments/summary?${query.toString()}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : 'Could not load payments',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  function preset(daysBack: number | 'all') {
    if (daysBack === 'all') {
      setFrom('');
      setTo('');
    } else {
      setFrom(nairobiDate(new Date(), daysBack));
      setTo(nairobiDate());
    }
  }

  return (
    <section>
      <h1>Payments collected</h1>
      <p className="page-intro">
        What each agent recorded as received on delivery. For what each agent
        still holds after expenses and money sent, see{' '}
        <Link to="/manager/cash">cash with agents</Link>.
      </p>

      <div className="actions wrap">
        <button type="button" className="secondary" onClick={() => preset(0)}>
          Today
        </button>
        <button type="button" className="secondary" onClick={() => preset(6)}>
          Last 7 days
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => preset('all')}
        >
          All time
        </button>
      </div>
      <div className="actions wrap">
        <label className="inline-row">
          From
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="inline-row">
          To
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="status">Loading…</p>}
      {data && data.agents.length === 0 && (
        <p className="muted">No payments recorded for these dates.</p>
      )}
      {data && data.agents.length > 0 && (
        <>
          {/* Phone: one card per agent, then the totals. */}
          <ul className="list md:hidden">
            {[
              ...data.agents.map((row) => ({
                ...row,
                key: row.agentUserId,
                all: false,
              })),
              {
                ...data.totals,
                agentName: 'All agents',
                key: 'all',
                all: true,
              },
            ].map((row) => (
              <li
                key={row.key}
                className={row.all ? 'item border-ink' : 'item'}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <strong>{row.agentName}</strong>
                  <strong className="text-lg">{formatKes(row.totalKes)}</strong>
                </div>
                <div className="mt-1 border-t border-grey-100 pt-1">
                  <div className="fact">
                    <span>Cash</span>
                    <span>{formatKes(row.cashKes)}</span>
                  </div>
                  <div className="fact">
                    <span>M-Pesa</span>
                    <span>{formatKes(row.mpesaKes)}</span>
                  </div>
                  <div className="fact">
                    <span>Payments</span>
                    <span>{row.payments}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="table-wrap hidden whitespace-nowrap md:block">
            <table>
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Cash</th>
                  <th>M-Pesa</th>
                  <th>Total</th>
                  <th>Payments</th>
                </tr>
              </thead>
              <tbody>
                {data.agents.map((row) => (
                  <tr key={row.agentUserId}>
                    <td>{row.agentName}</td>
                    <td>{formatKes(row.cashKes)}</td>
                    <td>{formatKes(row.mpesaKes)}</td>
                    <td>{formatKes(row.totalKes)}</td>
                    <td>{row.payments}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <strong>All agents</strong>
                  </td>
                  <td>
                    <strong>{formatKes(data.totals.cashKes)}</strong>
                  </td>
                  <td>
                    <strong>{formatKes(data.totals.mpesaKes)}</strong>
                  </td>
                  <td>
                    <strong>{formatKes(data.totals.totalKes)}</strong>
                  </td>
                  <td>
                    <strong>{data.totals.payments}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
